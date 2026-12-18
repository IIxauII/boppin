import type { Log } from "./lib/log";
import type { MusicAppId } from "@boppin/catalog";
import { coveredMusicApps, queuedFinders, type AnyFinder, type FoundDetails } from "./real-links";
import { bopIndex, type BopIndex } from "./bop-index";
import { lookRunning, type BopsObject, type LookLock } from "./bop-object";
import { createBopLines, type BopLines } from "./bop-lines";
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

/** Search links are built on read and never stored, so a music app added to the Catalog reaches old bops. */
export interface BopStore {
  readonly find: (way: WayIn, pastedLinks?: readonly string[]) => Promise<Bop | null>;
  readonly open: (id: string) => Promise<{ readonly bop: Bop; readonly looking: boolean } | null>;
  readonly connect: (id: string, request: Request, listener: LiveListener) => Promise<Response>;
  readonly isDue: (bop: Bop) => boolean;
  readonly recheckAsk: (bop: Bop, source: TrackMeta | null) => RecheckAsk;
  readonly startLook: (id: string) => Promise<boolean>;
  readonly recordPaste: (look: PasteLook) => Promise<PasteRecorded>;
  readonly recordFound: (id: string, links: readonly MusicAppLink[]) => Promise<void>;
  readonly recordLook: (look: LookResult) => Promise<Bop | null>;
  readonly queuedAsk: (id: string, finder: string) => Promise<TrackMeta | null>;
  readonly recordQueued: (id: string, finder: string, answer: QueuedAnswer) => Promise<void>;
}

export type WayIn =
  | { readonly id: string }
  /** Normalised. */
  | { readonly pastedLink: string }
  | { readonly track: { readonly musicApp: MusicAppId; readonly trackId: string } }
  | { readonly isrcs: readonly string[] };

export interface PasteLook {
  readonly source: { readonly meta: TrackMeta; readonly link: MusicAppLink };
  readonly links: readonly MusicAppLink[];
  readonly details: FoundDetails;
  readonly isrcs?: readonly string[];
  readonly failed: boolean;
  /** Normalised. */
  readonly pastedLinks: readonly string[];
}

export interface PasteRecorded {
  readonly bop: Bop;
  readonly joined: boolean;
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
  readonly finders: readonly AnyFinder[];
  readonly now: () => number;
  readonly log: Log;
}

/** Most answers come within a few seconds; a longer line's come after the pages stopped listening. */
const QUEUED_WAIT_MS = 30 * 1000;

function lookLock(now: number): LookLock {
  return { now, until: now + LOOK_LOCK_MS };
}

interface StoreParts {
  readonly object: (id: string) => DurableObjectStub<BopsObject>;
  readonly index: BopIndex;
  readonly bopLines: BopLines;
  readonly covered: ReadonlySet<MusicAppId>;
  readonly now: () => number;
}

export function bopStore({ db, bops, lines, finders, now, log }: BopStoreDeps): BopStore {
  const index = bopIndex(db, log);
  const object = (id: string) => bops.getByName(id);
  const covered = coveredMusicApps(finders);
  const bopLines = createBopLines({ object, index, lines, finders: queuedFinders(finders), now, log });
  const parts: StoreParts = { object, index, bopLines, covered, now };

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
    queuedAsk: bopLines.ask,
    recordQueued: bopLines.record,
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
  // The ISRCs are claimed before anything is stored, so a song someone bopped a moment ago joins that bop.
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

async function recordLook({ object, index, bopLines, now }: StoreParts, look: LookResult): Promise<Bop | null> {
  const { recording } = look.bop;
  const ask = recheckAsk(look.bop, look.source);
  const found = bopDetails(ask.details, look.details);
  const details = { ...found, isrc: recording.isrc ?? (await freeIsrc(index, found.isrc, recording.id)) };
  const links = [...realLinksByMusicApp(look.links).values()];
  const first = bopLines.first(details);
  const endedAt = now();
  const finished = await object(recording.id).finishLook(
    { ...details, checkedAt: checkedAt(look.failed, endedAt) },
    links,
    first.length === 0 ? null : { until: endedAt + QUEUED_WAIT_MS, finders: first },
  );
  if (finished === null) return null;
  await index.add(recording.id, finished.bop.links, []);
  await bopLines.enqueue(recording.id, finished.bop.recording, finished.queued);
  return withSearchLinks(finished.bop.recording, finished.bop.links);
}

async function freeIsrc(index: BopIndex, isrc: string | null, id: string): Promise<string | null> {
  return isrc !== null && (await index.claimIsrcs([isrc], id)) === id ? isrc : null;
}
