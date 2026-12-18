import type { BopStore } from "./bop-store";
import { Refusal, refused } from "@boppin/paste";
import { describe, logError, type Log } from "./lib/log";
import type { SourceMusicApp } from "./source-music-apps";
import type { IsrcSourcePlan } from "./isrc-sources";
import { pasteWith } from "./paste-look";
import { findersAtOnce, findRealLinks, type AnyFinder } from "./real-links";
import type { Steps } from "./look-steps";
import type { Bop } from "@boppin/bop";
import type { TrackMeta } from "./types";

/**
 * - Throws a Refusal, carrying its code, values and status, when the input can't be converted.
 *   Any other throw is a failed record step or a music app failure the caller answers with 502.
 * - A paste answers as soon as the bop is stored: the song's details and its ISRCs. When its source
 *   music app gives none, the ISRC sources are asked in turn (`askIsrcSources`). No ISRC, no bop. The
 *   finders not needed for that run after the answer, in `look`.
 * - A paste whose ISRCs a stored bop holds joins it: the first in source order. One whose source
 *   music app gives the ISRC joins without asking a finder. Any paste that joins a bop starts a re-check
 *   in `look` only when the bop is due.
 * - A known bop comes back without asking any music app. When it is due, a re-check runs in `look`.
 * - `look` is already running, never rejects, and stores each real link as it is found. The
 *   caller keeps its request alive for it (`ctx.waitUntil`).
 * - `upstreamCalls` counts the requests made before the answer, Apple's pages read in other
 *   invocations included.
 * - Logs at most one outcome event before the answer (made | joined), and one after it for the
 *   look (looked | look_failed, or rechecked | recheck_failed for a re-check), plus whatever the
 *   steps and the store log.
 */
export interface Looks {
  /** `ownHost` is the host boppin is served from for this request, so a pasted link to one of its own bops is recognised. */
  readonly paste: (input: string, ownHost?: string) => Promise<Pasted>;
  /**
   * A bop page opening. A person's opening starts a re-check when the bop is due and no look runs;
   * a Preview bot's never does. Null when there is no such bop.
   */
  readonly open: (id: string, byPerson: boolean) => Promise<Opened | null>;
}

export interface LooksOptions {
  /** Production runs each step as an invocation of its own. */
  readonly steps: Steps;
  /** Must read the same clock as `steps`' record steps: isDue and checked_at compare against each other. */
  readonly store: Pick<BopStore, "find" | "open" | "isDue" | "recheckAsk" | "startLook">;
  /** The ones switched on. */
  readonly finders: readonly AnyFinder[];
  /** The ones switched on. */
  readonly isrcSources: readonly IsrcSourcePlan[];
  /** The ones switched on: a paste from any other is refused before anything is asked. */
  readonly sourceMusicApps: readonly Pick<SourceMusicApp, "id">[];
  /** How long a paste waits for its ISRC sources. `ISRC_WAIT_MS` unless given. */
  readonly isrcWaitMs?: number | undefined;
  readonly log: Log;
}

export interface Pasted {
  readonly bop: Bop;
  /** True when the link was already known and no music app had to be asked before the answer. */
  readonly cached: boolean;
  readonly upstreamCalls: number;
  readonly look: Promise<void> | null;
}

export interface Opened {
  readonly bop: Bop;
  /** True while a look for the bop runs, this opening's own or an earlier one. */
  readonly looking: boolean;
  readonly look: Promise<void> | null;
}

export function createLooks(options: LooksOptions): Looks {
  return {
    async paste(input, ownHost) {
      const counter = counting(options.steps);
      const { bop, cached, nextLook } = await pasteWith(input, ownHost, { ...options, steps: counter.steps });
      // The look isn't counted: it runs after the answer.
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
      // Another opening may have taken the lock since: its look is running, so this page listens too.
      if (!(await options.store.startLook(id))) return { bop, looking: true, look: null };
      return { bop, looking: true, look: lookFor(bop, options, "rechecked") };
    },
  };
}

/** What a look is logged as once it ends. */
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
      // Record steps ask no music app.
      recordPaste: (look) => steps.recordPaste(look),
      recordFound: (id, links) => steps.recordFound(id, links),
      recordLook: (look) => steps.recordLook(look),
    },
  };
}

/**
 * The finders a bop is still missing real links from, after the answer, with the look lock held.
 * Also asks Spotify again when it only gave a title the first time. Never rejects: whatever
 * isn't stored stays a search link, and the lock frees itself.
 */
async function lookFor(bop: Bop, options: LooksOptions, outcome: LookOutcome): Promise<void> {
  const { recording } = bop;
  try {
    let source: TrackMeta | null = null;
    let failed = false;
    const sourceLink = bop.links.find((link) => link.match === "source");
    const spotifyOn = options.sourceMusicApps.some((musicApp) => musicApp.id === "spotify");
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
          // The look's end stores it, and sends it to the open pages then.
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

/** What a paste that threw ends in: its Refusal, or `lookFailed` for a failed step, which is logged. */
export function pasteRefusal(error: unknown): Refusal {
  if (error instanceof Refusal) return error;
  logError({ event: "paste_failed", error: describe(error) });
  return refused("lookFailed");
}

/** Whether music apps were asked before the answer, so a cache hit can be shown to have made no call. */
export function pastedHeaders(pasted: Pick<Pasted, "cached" | "upstreamCalls">): Record<string, string> {
  return { "X-Boppin-Cache": pasted.cached ? "HIT" : "MISS", "X-Boppin-Upstream-Calls": String(pasted.upstreamCalls) };
}

export { Refusal };
