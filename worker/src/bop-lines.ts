import { onMusicAppHost } from "@boppin/catalog";
import type { MusicAppLink } from "@boppin/bop";
import type { BopIndex } from "./bop-index";
import type { BopsObject } from "./bop-object";
import type { QueuedPlan } from "./bop-rows";
import { checkedAt, realLinksByMusicApp } from "./bop-rules";
import { describe, type Log } from "./lib/log";
import { lineOf, type Line, type QueuedAnswer } from "./line";
import type { QueuedFinder } from "./real-links";
import type { TrackMeta } from "./types";

export interface BopLinesDeps {
  readonly object: (id: string) => DurableObjectStub<BopsObject>;
  readonly index: BopIndex;
  readonly lines: DurableObjectNamespace<Line>;
  /** The ones switched on. */
  readonly finders: readonly QueuedFinder[];
  readonly now: () => number;
  readonly log: Log;
}

/** The bop store's side of the lines: which bops wait in them, what a line asks, and what its answer does to the bop. */
export interface BopLines {
  /** The finders that can run on `details` and follow no other: the ones a look's end queues. */
  readonly first: (details: TrackMeta) => QueuedPlan[];
  /**
   * The bop's wait for each of `names` was set first, so an answer can't come before it. No answer
   * coming ends it: with the followers when the line answered for this bop a moment ago, without
   * them when the finder wasn't asked at all. A line that couldn't be reached marks the look failed.
   */
  readonly enqueue: (id: string, details: TrackMeta, names: readonly string[]) => Promise<void>;
  /** As the bop store's `queuedAsk`. */
  readonly ask: (id: string, finder: string) => Promise<TrackMeta | null>;
  /** As the bop store's `recordQueued`. */
  readonly record: (id: string, finder: string, answer: QueuedAnswer) => Promise<void>;
}

export function createBopLines(deps: BopLinesDeps): BopLines {
  return {
    first: (details) =>
      deps.finders
        .filter((finder) => finder.queued.follows === undefined && finder.canRun(details))
        .map((finder) => queuedPlan(finder)),
    enqueue: (id, details, names) => enqueue(deps, id, details, names),
    ask: (id, finder) => ask(deps, id, finder),
    record: (id, finder, answer) => record(deps, id, finder, answer),
  };
}

const queuedPlan = (finder: QueuedFinder): QueuedPlan => ({ finder: finder.name, musicApps: finder.musicApps });

const finderNamed = (deps: BopLinesDeps, name: string) => deps.finders.find((finder) => finder.name === name);

const followersOf = (deps: BopLinesDeps, name: string) =>
  deps.finders.filter((finder) => finder.queued.follows === name);

async function enqueue(deps: BopLinesDeps, id: string, details: TrackMeta, names: readonly string[]): Promise<void> {
  for (const name of names) {
    const outcome = await intoLine(deps, id, details, name);
    if (outcome === "queued") continue;
    try {
      await settle(deps, id, {
        finder: name,
        links: [],
        checkedAtMost: outcome === "failed" ? checkedAt(true, deps.now()) : null,
        followers: outcome === "answered" ? followersOf(deps, name) : [],
      });
    } catch (error) {
      // The other finders are still queued; this one's wait runs out with the lock.
      deps.log({ event: "line_settle_failed", finder: name, id, error: describe(error) });
    }
  }
}

/** `answered` when the line answered for this bop a moment ago, `unasked` when the finder can't run on it. */
async function intoLine(
  deps: BopLinesDeps,
  id: string,
  details: TrackMeta,
  name: string,
): Promise<"queued" | "answered" | "unasked" | "failed"> {
  if (finderNamed(deps, name)?.canRun(details) !== true) return "unasked";
  try {
    return (await lineOf(deps.lines, name).enqueue(name, id)) ? "queued" : "answered";
  } catch (error) {
    deps.log({ event: "line_enqueue_failed", finder: name, id, error: describe(error) });
    return "failed";
  }
}

/** Ends the bop's wait for `finder` with what came of it, and queues the `followers` the bop still wants. */
async function settle(
  deps: BopLinesDeps,
  id: string,
  ended: {
    readonly finder: string;
    readonly links: readonly MusicAppLink[];
    readonly checkedAtMost: number | null;
    readonly followers: readonly QueuedFinder[];
  },
): Promise<void> {
  const settled = await deps.object(id).queuedAnswered(
    ended.finder,
    ended.links,
    ended.checkedAtMost,
    ended.followers.map((follower) => queuedPlan(follower)),
  );
  if (settled === null) return;
  if (ended.links.length > 0) await deps.index.add(id, settled.bop.links, []);
  await enqueue(deps, id, settled.bop.recording, settled.queued);
}

async function ask(deps: BopLinesDeps, id: string, name: string): Promise<TrackMeta | null> {
  const finder = finderNamed(deps, name);
  const stored = finder === undefined ? null : await deps.object(id).read();
  if (finder === undefined || stored === null) return null;
  const real = realLinksByMusicApp(stored.links);
  if (finder.musicApps.every((musicApp) => real.has(musicApp))) return null;
  const { title, artist, album, durationMs, artworkUrl, isrc } = stored.recording;
  return { title, artist, album, durationMs, artworkUrl, isrc };
}

async function record(deps: BopLinesDeps, id: string, finder: string, answer: QueuedAnswer): Promise<void> {
  if (answer.kind === "answered") {
    const links = [...realLinksByMusicApp(answer.links.filter(onMusicAppHost)).values()];
    await settle(deps, id, { finder, links, checkedAtMost: null, followers: followersOf(deps, finder) });
  } else {
    // A failed answer only ever moves the check back: the look itself may have failed sooner.
    const checkedAtMost = answer.kind === "failed" ? checkedAt(true, deps.now()) : null;
    await settle(deps, id, { finder, links: [], checkedAtMost, followers: [] });
  }
}
