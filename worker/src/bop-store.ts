import type { Log } from "./lib/log";
import type { MusicAppId } from "@boppin/catalog";
import { coveredMusicApps, queuedFinders, type AnyFinder, type FoundDetails } from "./real-links";
import { bopIndex, type BopIndex } from "./bop-index";
import { lookRunning, type BopsObject, type LookLock } from "./bop-object";
import { bopQueue, type BopQueue } from "./bop-queue";
import {
  bopDetails,
  checkedAt,
  dueIfCheckedBy,
  isDue,
  realLinksByMusicApp,
  recheckAsk,
  withSearchLinks,
  type RecheckAsk,
} from "./bop-rules";
import type { Line, QueuedAnswer } from "./line";
import { LOOK_LOCK_MS, newShareId, type Bop, type MusicAppLink, type Recording } from "@boppin/bop";
import type { TrackMeta } from "./types";
import { LIVE_LISTENER_HEADER, type LiveListener } from "./live-messages";

/**
 * The bop rules, over each bop's own object (`src/bop-object.ts`) and D1's index. Only real links
 * are stored: search links are built on read from the bop's details as they are now, so a music app added
 * to the Catalog reaches old bops. The record operations take and return plain data so production
 * can run each as its own invocation through the `STEPS` service binding.
 */
export interface BopStore {
  /** A found bop is remembered for `pastedLinks` from now on. */
  readonly find: (way: WayIn, pastedLinks?: readonly string[]) => Promise<Bop | null>;
  /** A bop page opening: the bop, and whether a look for it is running. */
  readonly open: (id: string) => Promise<{ readonly bop: Bop; readonly looking: boolean } | null>;
  /** A bop page's socket, answered by the bop's object. */
  readonly connect: (id: string, request: Request, listener: LiveListener) => Promise<Response>;
  readonly isDue: (bop: Bop) => boolean;
  readonly recheckAsk: (bop: Bop, source: TrackMeta | null) => RecheckAsk;
  /**
   * Takes the bop's look lock: false while another look holds it, or with no bop. The lock frees
   * itself when the look's end is recorded, or about 35 s after it was taken.
   */
  readonly startLook: (id: string) => Promise<boolean>;
  /**
   * Joins the bop that already holds one of the paste's ISRCs, the first in source order, if any. Takes the look lock when a music app some
   * finder covers is left without a real link, so the caller can look for it after answering. A
   * paste that joins takes it only when the bop is due, as `isDue` has it.
   */
  readonly recordPaste: (look: PasteLook) => Promise<PasteRecorded>;
  /** Stores a running look's links as they arrive, and sends them to the bop's open pages. */
  readonly recordFound: (id: string, links: readonly MusicAppLink[]) => Promise<void>;
  /**
   * Records the look's end and frees its lock. A bop that a queued finder can run on, with one of
   * that finder's music apps left without a real link, goes into the finder's line, and the lock is held
   * until every such answer is stored, so open pages get those links too. Null when the bop is gone.
   */
  readonly recordLook: (look: LookResult) => Promise<Bop | null>;
  /**
   * What a line asks its finder about a bop. Null when there is nothing to ask: the bop is gone,
   * or has a real link for each of the finder's music apps by now.
   */
  readonly queuedAsk: (id: string, finder: string) => Promise<TrackMeta | null>;
  /**
   * A line's answer for a bop. An answer puts the bop into the line of each finder that follows
   * this one and that it still wants. A failed answer, the line's last try, marks the look failed.
   */
  readonly recordQueued: (id: string, finder: string, answer: QueuedAnswer) => Promise<void>;
}

export type WayIn =
  | { readonly id: string }
  /** Normalised. */
  | { readonly pastedLink: string }
  | { readonly track: { readonly musicApp: MusicAppId; readonly trackId: string } }
  /** The bop of the first that leads to one. */
  | { readonly isrcs: readonly string[] };

export interface PasteLook {
  readonly source: { readonly meta: TrackMeta; readonly link: MusicAppLink };
  readonly links: readonly MusicAppLink[];
  readonly details: FoundDetails;
  /**
   * Every ISRC kept for the song, in source order: the bop shows the first. Without it, the one in
   * the details.
   */
  readonly isrcs?: readonly string[];
  /** Also true when the source gave only a title, so the look is repeated soon. */
  readonly failed: boolean;
  /** Normalised. */
  readonly pastedLinks: readonly string[];
}

export interface PasteRecorded {
  readonly bop: Bop;
  readonly joined: boolean;
  /** True when this paste took the look lock: its caller runs the rest of the look. */
  readonly startedLook: boolean;
}

export interface LookResult {
  readonly bop: Bop;
  readonly source: TrackMeta | null;
  readonly links: readonly MusicAppLink[];
  readonly details: FoundDetails;
  readonly failed: boolean;
}

export interface BopStoreDeps {
  readonly db: D1Database;
  readonly bops: DurableObjectNamespace<BopsObject>;
  readonly lines: DurableObjectNamespace<Line>;
  /** Every finder that is switched on. One left out is never queued, and its music apps make no bop due. */
  readonly finders: readonly AnyFinder[];
  readonly now: () => number;
  readonly log: Log;
}

/** Most answers come within a few seconds; a longer line's come after the pages stopped listening. */
const QUEUED_WAIT_MS = 30 * 1000;

function lookLock(now: number): LookLock {
  return { now, until: now + LOOK_LOCK_MS };
}

/** What the store's operations work on. */
interface StoreParts {
  readonly object: (id: string) => DurableObjectStub<BopsObject>;
  readonly index: BopIndex;
  readonly queue: BopQueue;
  /** The music apps some finder covers. */
  readonly covered: ReadonlySet<MusicAppId>;
  readonly now: () => number;
}

export function bopStore({ db, bops, lines, finders, now, log }: BopStoreDeps): BopStore {
  const index = bopIndex(db, log);
  const object = (id: string) => bops.getByName(id);
  const covered = coveredMusicApps(finders);
  const queue = bopQueue({ object, index, lines, finders: queuedFinders(finders), now, log });
  const parts: StoreParts = { object, index, queue, covered, now };

  return {
    find: (way, pastedLinks = []) => find(parts, way, pastedLinks),

    async open(id) {
      const stored = await object(id).read();
      if (stored === null) return null;
      return {
        bop: withSearchLinks(stored.recording, stored.links),
        looking: lookRunning(stored.lookUntil, now()),
      };
    },

    connect(id, request, listener) {
      const forListener = new Request(request);
      forListener.headers.set(LIVE_LISTENER_HEADER, listener);
      return object(id).fetch(forListener);
    },

    startLook(id) {
      const lock = lookLock(now());
      return object(id).startLook(lock.now, lock.until);
    },

    isDue: (bop) => isDue(bop, covered, now()),
    recheckAsk,
    recordPaste: (look) => recordPaste(parts, look),

    async recordFound(id, links) {
      const bop = await object(id).found([...realLinksByMusicApp(links).values()]);
      if (bop !== null) await index.add(id, bop.links, []);
    },

    recordLook: (look) => recordLook(parts, look),
    queuedAsk: queue.ask,
    recordQueued: queue.record,
  };
}

function idFor(index: BopIndex, way: WayIn): Promise<string | null> {
  if ("id" in way) return Promise.resolve(way.id);
  if ("pastedLink" in way) return index.idByPastedLink(way.pastedLink);
  if ("track" in way) return index.idByTrack(way.track.musicApp, way.track.trackId);
  return index.idByIsrcs(way.isrcs);
}

async function find({ object, index }: StoreParts, way: WayIn, pastedLinks: readonly string[]): Promise<Bop | null> {
  const id = await idFor(index, way);
  if (id === null) return null;
  const stored = await object(id).read();
  if (stored === null) return null;
  await index.add(id, [], pastedLinks);
  return withSearchLinks(stored.recording, stored.links);
}

async function recordPaste({ object, index, covered, now }: StoreParts, look: PasteLook): Promise<PasteRecorded> {
  const details = bopDetails(look.source.meta, look.details);
  // The pasted link comes first, so no link found for its music app replaces it.
  const links = [...realLinksByMusicApp([look.source.link, ...look.links]).values()];
  const pastedAt = now();
  // The ISRCs are claimed in the index before anything is stored, so a recording already bopped
  // from another link (or a moment ago by someone else) goes to that bop's object, which joins it.
  const isrcs = look.isrcs ?? (details.isrc === null ? [] : [details.isrc]);
  const fresh = newShareId();
  const id = isrcs.length === 0 ? fresh : await index.claimIsrcs(isrcs, fresh);
  const recording: Recording = {
    id,
    ...details,
    isrc: isrcs[0] ?? null,
    createdAt: pastedAt,
    checkedAt: checkedAt(look.failed, pastedAt),
  };
  const { bop, joined, started } = await object(id).record(recording, links, {
    ...lookLock(pastedAt),
    forMusicApps: [...covered],
    dueIfCheckedBy: dueIfCheckedBy(pastedAt),
  });
  await index.add(id, bop.links, look.pastedLinks);
  return { bop: withSearchLinks(bop.recording, bop.links), joined, startedLook: started };
}

async function recordLook({ object, index, queue, now }: StoreParts, look: LookResult): Promise<Bop | null> {
  const { recording } = look.bop;
  const ask = recheckAsk(look.bop, look.source);
  const found = bopDetails(ask.details, look.details);
  const details = { ...found, isrc: recording.isrc ?? (await freeIsrc(index, found.isrc, recording.id)) };
  const links = [...realLinksByMusicApp(look.links).values()];
  const first = queue.first(details);
  const endedAt = now();
  const finished = await object(recording.id).finishLook(
    { ...details, checkedAt: checkedAt(look.failed, endedAt) },
    links,
    first.length === 0 ? null : { until: endedAt + QUEUED_WAIT_MS, finders: first },
  );
  if (finished === null) return null;
  await index.add(recording.id, finished.bop.links, []);
  await queue.enqueue(recording.id, finished.bop.recording, finished.queued);
  return withSearchLinks(finished.bop.recording, finished.bop.links);
}

/** The ISRC is only ever filled in, and is left empty when another bop already holds it. */
async function freeIsrc(index: BopIndex, isrc: string | null, id: string): Promise<string | null> {
  return isrc !== null && (await index.claimIsrcs([isrc], id)) === id ? isrc : null;
}
