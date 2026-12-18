import type { BopStore } from "./bop-store";
import { Refusal, notALink, notASourceMusicApp, parseLink, refused, type TrackRef } from "@boppin/paste";
import { musicAppNotAnswering } from "./lib/errors";
import { describe, logError, type Log } from "./lib/log";
import { CATALOG, musicAppName, type MusicAppId } from "@boppin/catalog";
import type { SourceMusicApp } from "./source-music-apps";
import { askIsrcSources, type IsrcSourcePlan } from "./isrc-sources";
import {
  findersAtOnce,
  findRealLinks,
  pasteFinders,
  type AnyFinder,
  type FinderPlan,
  type RealLinks,
} from "./real-links";
import type { Outcome, Steps } from "./look-steps";
import type { Bop, MusicAppLink } from "@boppin/bop";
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

/** `nextLook` names the look to run after the answer, its lock already taken. */
type PastedBop = Pick<Pasted, "bop" | "cached"> & { readonly nextLook: LookOutcome | null };

type LookOutcome = "looked" | "rechecked";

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

/** No finder can fail the paste: a miss leaves the search link. */
function findLinks(
  details: TrackMeta,
  missing: readonly MusicAppId[],
  finders: readonly FinderPlan[],
  options: LooksOptions,
  onFound?: (links: readonly MusicAppLink[]) => Promise<void>,
): Promise<RealLinks> {
  return findRealLinks(details, missing, (finder, known) => options.steps.findLinks(finder, known), finders, onFound);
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
    const found = await findLinks(
      ask.details,
      ask.musicApps,
      findersAtOnce(options.finders),
      options,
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

async function reuse(bop: Bop, options: LooksOptions): Promise<PastedBop> {
  const due = options.store.isDue(bop) && (await options.store.startLook(bop.recording.id));
  return { bop, cached: true, nextLook: due ? "rechecked" : null };
}

async function pasteWith(input: string, ownHost: string | undefined, options: LooksOptions): Promise<PastedBop> {
  const { store } = options;
  const parsed = parseLink(input, ownHost);
  if (parsed.kind === "words") throw notALink();
  if (
    (parsed.kind === "track" || parsed.kind === "short") &&
    !options.sourceMusicApps.some((musicApp) => musicApp.id === parsed.musicApp)
  ) {
    throw notASourceMusicApp(musicAppName(parsed.musicApp));
  }

  // A share ID is random, so a missing one has nothing to look up.
  if (parsed.kind === "bop") {
    const bop = await store.find({ id: parsed.id });
    if (bop === null) throw refused("noSuchBop");
    return reuse(bop, options);
  }

  const pastedLinks: string[] = [];
  let track: TrackRef;
  let sourceInHand: { meta: TrackMeta; link: MusicAppLink } | null = null;
  if (parsed.kind === "isrc") {
    const byIsrc = await store.find({ isrcs: [parsed.isrc] });
    if (byIsrc !== null) return reuse(byIsrc, options);
    const onDeezer = await options.steps.isrc(parsed.isrc);
    if (!onDeezer.ok) throw failure(onDeezer);
    track = onDeezer.track;
    sourceInHand = { meta: onDeezer.meta, link: onDeezer.link };
    pastedLinks.push(track.canonical);
  } else {
    pastedLinks.push(parsed.canonical);
    const cached = await store.find({ pastedLink: parsed.canonical });
    if (cached !== null) return reuse(cached, options);

    if (parsed.kind === "short") {
      const expanded = await options.steps.expand(parsed);
      if (!expanded.ok) throw failure(expanded);
      track = expanded.track;
      pastedLinks.push(track.canonical);
      const viaTarget = await store.find({ pastedLink: track.canonical }, pastedLinks);
      if (viaTarget !== null) return reuse(viaTarget, options);
    } else {
      track = parsed;
    }
  }

  // An earlier bop pasted from another music app may already link to this track.
  const linked = await store.find({ track: { musicApp: track.musicApp, trackId: track.id } }, pastedLinks);
  if (linked !== null) return reuse(linked, options);

  let source = sourceInHand;
  if (source === null) {
    const looked = await options.steps.source(track);
    if (!looked.ok) throw failure(looked);
    source = looked;
  }

  const { isrcs, found, known, musicAppFailed } = await isrcsOf(
    track,
    source.meta,
    parsed.kind === "isrc" ? parsed.isrc : null,
    options,
  );
  // The ISRC is what keeps one bop per song. A new bop can't be made from details it may not keep:
  // it needs a finder's title (bopDetails).
  const withoutDetails = source.meta.notKept === true && !known && found.details.title === undefined;
  if (isrcs.length === 0 || withoutDetails) {
    if (musicAppFailed) throw musicAppNotAnswering();
    throw refused("songNotFound");
  }

  // A look that failed, or that had only a title to go on, is repeated sooner than a clean miss.
  const recorded = await options.steps.recordPaste({
    source: { meta: source.meta, link: source.link },
    links: found.links,
    details: found.details,
    isrcs,
    failed: found.failed || source.meta.artist.length === 0,
    pastedLinks,
  });

  options.log({
    event: recorded.joined ? "joined" : "made",
    id: recorded.bop.recording.id,
    source: track.musicApp,
    isrc: recorded.bop.recording.isrc,
    matches: Object.fromEntries(recorded.bop.links.map((link) => [link.musicApp, link.match])),
  });
  return {
    bop: recorded.bop,
    cached: false,
    nextLook: recorded.startedLook ? (recorded.joined ? "rechecked" : "looked") : null,
  };
}

interface PasteIsrcs {
  /** In source order: the bop shows the first. */
  readonly isrcs: readonly string[];
  /** What the paste found before its answer, beside the source music app's own details. */
  readonly found: RealLinks;
  /** True when a stored bop holds the source music app's ISRC, so no finder was asked. */
  readonly known: boolean;
  /** True when no ISRC was found because a music app failed. */
  readonly musicAppFailed: boolean;
}

/**
 * A bop that already holds the source music app's ISRC is joined without waiting for a finder: what the
 * bop is missing is looked for after the answer, and only when it is due. A pasted ISRC was looked
 * up before Deezer was asked. Without an ISRC from the source music app, the ISRC sources are asked.
 */
async function isrcsOf(
  track: TrackRef,
  meta: TrackMeta,
  pastedIsrc: string | null,
  options: LooksOptions,
): Promise<PasteIsrcs> {
  if (meta.isrc === null) {
    const chain = await askIsrcSources(
      { track, details: meta },
      options.isrcSources,
      (source, ask) => options.steps.findIsrcs(source, ask),
      options.isrcWaitMs,
    );
    if (chain.ranOut) options.log({ event: "isrc_wait_ran_out", source: track.musicApp });
    return { isrcs: chain.isrcs, found: chain, known: false, musicAppFailed: chain.musicAppFailed };
  }
  const isrcs = [meta.isrc];
  const known = pastedIsrc !== meta.isrc && (await options.store.find({ isrcs })) !== null;
  const missing = CATALOG.map((musicApp) => musicApp.id).filter((musicApp) => musicApp !== track.musicApp);
  const found = known ? NOTHING_FOUND : await findLinks(meta, missing, pasteFinders(options.finders), options);
  return { isrcs, found, known, musicAppFailed: found.failed };
}

const NOTHING_FOUND: RealLinks = { links: [], details: {}, failed: false };

function failure(outcome: Extract<Outcome<unknown>, { ok: false }>): Error {
  return outcome.refused === null ? new Error(outcome.error) : new Refusal(outcome.refused);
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
