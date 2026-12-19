import type { BopStore } from "../bops/bop-store";
import { Refusal, refused } from "@boppin/paste";
import { describe, logError, type Log } from "../lib/log";
import type { SourceMusicApp } from "../music-apps/source-music-apps";
import type { IsrcSourcePlan } from "../isrc-sources/isrc-sources";
import { pasteWith } from "./paste-look";
import { findersAtOnce, findRealLinks } from "../finders/real-links";
import type { AnyFinder } from "../music-apps/finder-types";
import type { Steps } from "../look-steps/look-steps";
import type { Bop } from "@boppin/bop";
import type { TrackMeta } from "../lib/types";

export interface Looks {
  readonly paste: (input: string, ownHost?: string) => Promise<Pasted>;
  readonly open: (id: string, byPerson: boolean) => Promise<Opened | null>;
}

export interface LooksOptions {
  readonly steps: Steps;
  /** Must read the same clock as `steps`' record steps: `isDue` compares with the `checked_at` they write. */
  readonly store: Pick<BopStore, "find" | "open" | "isDue" | "recheckAsk" | "startLook">;
  readonly finders: readonly AnyFinder[];
  readonly isrcSources: readonly IsrcSourcePlan[];
  readonly sourceMusicApps: readonly Pick<SourceMusicApp, "id">[];
  readonly isrcWaitMs?: number | undefined;
  readonly log: Log;
}

export interface Pasted {
  readonly bop: Bop;
  readonly cached: boolean;
  readonly upstreamCalls: number;
  /** Already running: Workers cuts it off after the answer unless the request passes it to `ctx.waitUntil`. */
  readonly look: Promise<void> | null;
}

export interface Opened {
  readonly bop: Bop;
  readonly looking: boolean;
  readonly look: Promise<void> | null;
}

export function createLooks(options: LooksOptions): Looks {
  return {
    async paste(input, ownHost) {
      const counter = counting(options.steps);
      const { bop, cached, nextLook } = await pasteWith(input, ownHost, { ...options, steps: counter.steps });
      return {
        bop,
        cached,
        upstreamCalls: counter.calls(),
        look: nextLook === null ? null : lookFor(bop, options, nextLook),
      };
    },

    async open(id, byPerson) {
      const opened = await options.store.open(id);
      if (opened === null) return null;
      const { bop, looking } = opened;
      if (looking || !byPerson || !options.store.isDue(bop)) return { bop, looking, look: null };
      // Another opening may have taken the lock since the read above.
      if (!(await options.store.startLook(id))) return { bop, looking: true, look: null };
      return { bop, looking: true, look: lookFor(bop, options, "rechecked") };
    },
  };
}

export type LookOutcome = "looked" | "rechecked";

function counting(steps: Steps): { readonly steps: Steps; readonly calls: () => number } {
  let total = 0;
  const add = async <T extends { calls: number }>(pending: Promise<T>): Promise<T> => {
    const result = await pending;
    total += result.calls;
    return result;
  };
  return {
    calls: () => total,
    steps: {
      expand: (short) => add(steps.expand(short)),
      isrc: (isrc) => add(steps.isrc(isrc)),
      source: (track) => add(steps.source(track)),
      findLinks: (finder, details) => add(steps.findLinks(finder, details)),
      findIsrcs: (source, ask) => add(steps.findIsrcs(source, ask)),
      recordPaste: (look) => steps.recordPaste(look),
      recordFound: (id, links) => steps.recordFound(id, links),
      recordLook: (look) => steps.recordLook(look),
    },
  };
}

/** A look that fails needn't release its lock, which runs out by itself. */
async function lookFor(bop: Bop, options: LooksOptions, outcome: LookOutcome): Promise<void> {
  const { recording } = bop;
  try {
    let source: TrackMeta | null = null;
    let failed = false;
    const sourceLink = bop.links.find((link) => link.match === "source");
    const spotifyOn = options.sourceMusicApps.some((musicApp) => musicApp.id === "spotify");
    // An older boppin made a bop from a title alone, when Spotify gave no more.
    if (
      spotifyOn &&
      recording.artist.length === 0 &&
      sourceLink?.musicApp === "spotify" &&
      sourceLink.trackId !== null
    ) {
      const again = await options.steps.source({
        kind: "track",
        musicApp: "spotify",
        id: sourceLink.trackId,
        storefront: null,
        canonical: sourceLink.url,
      });
      if (again.ok && again.meta.artist.length > 0) source = again.meta;
      else failed = true;
    }
    const ask = options.store.recheckAsk(bop, source);
    const found = await findRealLinks(
      ask.details,
      ask.musicApps,
      (finder, known) => options.steps.findLinks(finder, known),
      findersAtOnce(options.finders),
      async (links) => {
        try {
          await options.steps.recordFound(recording.id, links);
        } catch (error) {
          options.log({ event: "found_write_failed", id: recording.id, error: describe(error) });
        }
      },
    );
    failed = failed || found.failed;

    await options.steps.recordLook({ bop, source, links: found.links, details: found.details, failed });
    options.log({ event: outcome, id: recording.id, found: found.links.map((link) => link.musicApp), failed });
  } catch (error) {
    options.log({
      event: outcome === "looked" ? "look_failed" : "recheck_failed",
      id: recording.id,
      error: describe(error),
    });
  }
}

export function pasteRefusal(error: unknown): Refusal {
  if (error instanceof Refusal) return error;
  logError({ event: "paste_failed", error: describe(error) });
  return refused("lookFailed");
}

export function pastedHeaders(pasted: Pick<Pasted, "cached" | "upstreamCalls">): Record<string, string> {
  return { "X-Boppin-Cache": pasted.cached ? "HIT" : "MISS", "X-Boppin-Upstream-Calls": String(pasted.upstreamCalls) };
}

export { Refusal };
