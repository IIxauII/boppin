import { describe, type Log } from "./lib/log";
import { onMusicAppHost, onArtworkHost, CATALOG, type MusicAppId } from "@boppin/catalog";
import { searchLink } from "./music-apps/music-app-links";
import { coveredMusicApps, queuedFinders, type AnyFinder, type FoundDetails, type QueuedFinder } from "./real-links";
import { lookRunning, type BopsObject, type LookLock, type QueuedPlan } from "./bop-object";
import { lineOf, type Line, type QueuedAnswer } from "./line";
import { isRealMatch, LOOK_LOCK_MS, newShareId, type Bop, type MusicAppLink, type Recording } from "@boppin/bop";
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

export interface RecheckAsk {
  readonly musicApps: readonly MusicAppId[];
  readonly details: TrackMeta;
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

const RECHECK_AFTER_MS = 24 * 60 * 60 * 1000;
const RETRY_AFTER_FAILURE_MS = 10 * 60 * 1000;
/** Most answers come within a few seconds; a longer line's come after the pages stopped listening. */
const QUEUED_WAIT_MS = 30 * 1000;

function lookLock(now: number): LookLock {
  return { now, until: now + LOOK_LOCK_MS };
}

function realLinksByMusicApp(links: readonly MusicAppLink[]): Map<MusicAppId, MusicAppLink> {
  const real = new Map<MusicAppId, MusicAppLink>();
  for (const link of links) {
    if (isRealMatch(link.match) && !real.has(link.musicApp)) real.set(link.musicApp, link);
  }
  return real;
}

function missingMusicApps(bop: Bop): MusicAppId[] {
  const real = realLinksByMusicApp(bop.links);
  return CATALOG.map((musicApp) => musicApp.id).filter((musicApp) => !real.has(musicApp));
}

function recheckAsk(bop: Bop, source: TrackMeta | null): RecheckAsk {
  const { title, artist, album, durationMs, artworkUrl } = source ?? bop.recording;
  return {
    musicApps: missingMusicApps(bop),
    details: { title, artist, album, durationMs, artworkUrl, isrc: bop.recording.isrc },
  };
}

const queuedPlan = (finder: QueuedFinder): QueuedPlan => ({ finder: finder.name, musicApps: finder.musicApps });

export function bopStore(deps: BopStoreDeps): BopStore {
  const index = bopIndex(deps.db, deps.log);
  const object = (id: string) => deps.bops.getByName(id);
  const covered = coveredMusicApps(deps.finders);
  const queued = queuedFinders(deps.finders);
  const followersOf = (name: string) => queued.filter((finder) => finder.queued.follows === name);

  function idFor(way: WayIn): Promise<string | null> {
    if ("id" in way) return Promise.resolve(way.id);
    if ("pastedLink" in way) return index.idByPastedLink(way.pastedLink);
    if ("track" in way) return index.idByTrack(way.track.musicApp, way.track.trackId);
    return index.idByIsrcs(way.isrcs);
  }

  /** A failed look is backdated so it falls due after the short wait, not a full day. */
  function checkedAt(failed: boolean, now = deps.now()): number {
    return failed ? now - RECHECK_AFTER_MS + RETRY_AFTER_FAILURE_MS : now;
  }

  /**
   * The bop's wait for each of `names` was set first, so an answer can't come before it. No answer
   * coming ends it: with the followers when the line answered for this bop a moment ago, without
   * them when the finder wasn't asked at all. A line that couldn't be reached marks the look failed.
   */
  async function enqueue(id: string, details: TrackMeta, names: readonly string[]): Promise<void> {
    for (const name of names) {
      const finder = queued.find((candidate) => candidate.name === name);
      let outcome: "queued" | "answered" | "unasked" | "failed" = "unasked";
      if (finder?.canRun(details) === true) {
        try {
          outcome = (await lineOf(deps.lines, name).enqueue(name, id)) ? "queued" : "answered";
        } catch (error) {
          outcome = "failed";
          deps.log({ event: "line_enqueue_failed", finder: name, id, error: describe(error) });
        }
      }
      if (outcome === "queued") continue;
      try {
        await settle(
          id,
          name,
          [],
          outcome === "failed" ? checkedAt(true) : null,
          outcome === "answered" ? followersOf(name) : [],
        );
      } catch (error) {
        // The other finders are still queued; this one's wait runs out with the lock.
        deps.log({ event: "line_settle_failed", finder: name, id, error: describe(error) });
      }
    }
  }

  async function settle(
    id: string,
    finder: string,
    links: readonly MusicAppLink[],
    checkedAtMost: number | null,
    followers: readonly QueuedFinder[],
  ): Promise<void> {
    const settled = await object(id).queuedAnswered(
      finder,
      links,
      checkedAtMost,
      followers.map((follower) => queuedPlan(follower)),
    );
    if (settled === null) return;
    if (links.length > 0) await index.add(id, settled.bop.links, []);
    await enqueue(id, settled.bop.recording, settled.queued);
  }

  return {
    async find(way, pastedLinks = []) {
      const id = await idFor(way);
      if (id === null) return null;
      const stored = await object(id).read();
      if (stored === null) return null;
      await index.add(id, [], pastedLinks);
      return withSearchLinks(stored.recording, stored.links);
    },

    async open(id) {
      const stored = await object(id).read();
      if (stored === null) return null;
      return {
        bop: withSearchLinks(stored.recording, stored.links),
        looking: lookRunning(stored.lookUntil, deps.now()),
      };
    },

    connect(id, request, listener) {
      const forListener = new Request(request);
      forListener.headers.set(LIVE_LISTENER_HEADER, listener);
      return object(id).fetch(forListener);
    },

    startLook(id) {
      const { now, until } = lookLock(deps.now());
      return object(id).startLook(now, until);
    },

    isDue(bop) {
      return (
        missingMusicApps(bop).some((musicApp) => covered.has(musicApp)) &&
        deps.now() - bop.recording.checkedAt >= RECHECK_AFTER_MS
      );
    },

    recheckAsk,

    async recordPaste(look) {
      const details = bopDetails(look.source.meta, look.details);
      // The pasted link comes first, so no link found for its music app replaces it.
      const links = [...realLinksByMusicApp([look.source.link, ...look.links]).values()];
      const now = deps.now();
      // The ISRCs are claimed in the index before anything is stored, so a recording already bopped
      // from another link (or a moment ago by someone else) goes to that bop's object, which joins it.
      const isrcs = look.isrcs ?? (details.isrc === null ? [] : [details.isrc]);
      const fresh = newShareId();
      const id = isrcs.length === 0 ? fresh : await index.claimIsrcs(isrcs, fresh);
      const recording: Recording = {
        id,
        ...details,
        isrc: isrcs[0] ?? null,
        createdAt: now,
        checkedAt: checkedAt(look.failed, now),
      };
      const { bop, joined, started } = await object(id).record(recording, links, {
        ...lookLock(now),
        forMusicApps: [...covered],
        dueIfCheckedBy: now - RECHECK_AFTER_MS,
      });
      await index.add(id, bop.links, look.pastedLinks);
      return { bop: withSearchLinks(bop.recording, bop.links), joined, startedLook: started };
    },

    async recordFound(id, links) {
      const bop = await object(id).found([...realLinksByMusicApp(links).values()]);
      if (bop !== null) await index.add(id, bop.links, []);
    },

    async recordLook(look) {
      const { recording } = look.bop;
      const ask = recheckAsk(look.bop, look.source);
      const details = bopDetails(ask.details, look.details);
      // The ISRC is only ever filled in, and is left empty when another bop already holds it.
      let isrc = recording.isrc;
      if (
        isrc === null &&
        details.isrc !== null &&
        (await index.claimIsrcs([details.isrc], recording.id)) === recording.id
      )
        isrc = details.isrc;
      const links = [...realLinksByMusicApp(look.links).values()];
      const first = queued.filter(
        (finder) => finder.queued.follows === undefined && finder.canRun({ ...details, isrc }),
      );
      const now = deps.now();
      const queue =
        first.length === 0 ? null : { until: now + QUEUED_WAIT_MS, finders: first.map((finder) => queuedPlan(finder)) };
      const finished = await object(recording.id).finishLook(
        { ...details, isrc, checkedAt: checkedAt(look.failed, now) },
        links,
        queue,
      );
      if (finished === null) return null;
      await index.add(recording.id, finished.bop.links, []);
      await enqueue(recording.id, finished.bop.recording, finished.queued);
      return withSearchLinks(finished.bop.recording, finished.bop.links);
    },

    async queuedAsk(id, name) {
      const finder = queued.find((candidate) => candidate.name === name);
      const stored = finder === undefined ? null : await object(id).read();
      if (finder === undefined || stored === null) return null;
      const real = realLinksByMusicApp(stored.links);
      if (finder.musicApps.every((musicApp) => real.has(musicApp))) return null;
      const { title, artist, album, durationMs, artworkUrl, isrc } = stored.recording;
      return { title, artist, album, durationMs, artworkUrl, isrc };
    },

    async recordQueued(id, finder, answer) {
      if (answer.kind === "answered") {
        const links = [...realLinksByMusicApp(answer.links.filter(onMusicAppHost)).values()];
        await settle(id, finder, links, null, followersOf(finder));
      } else {
        // A failed answer only ever moves the check back: the look itself may have failed sooner.
        await settle(id, finder, [], answer.kind === "failed" ? checkedAt(true) : null, []);
      }
    },
  };
}

function withSearchLinks(recording: Recording, links: readonly MusicAppLink[]): Bop {
  const real = realLinksByMusicApp(links);
  return {
    recording,
    links: CATALOG.map((musicApp) => real.get(musicApp.id) ?? searchLink(musicApp.id, recording)),
  };
}

type BopDetails = Omit<Recording, "id" | "createdAt" | "checkedAt">;

/**
 * Of `notKept` details only the ISRC stays. A paste makes a new bop from them only with a
 * found title; a join keeps the bop's own details.
 */
function bopDetails(source: TrackMeta, found: FoundDetails): BopDetails {
  const kept: TrackMeta = source.notKept
    ? { title: found.title ?? "", artist: "", album: null, durationMs: null, artworkUrl: null, isrc: source.isrc }
    : source;
  return {
    isrc: kept.isrc ?? found.isrc ?? null,
    title: kept.title,
    artist: kept.artist.length > 0 ? kept.artist : (found.artist ?? ""),
    album: kept.album ?? found.album ?? null,
    durationMs: kept.durationMs ?? found.durationMs ?? null,
    artworkUrl: safeArtwork(kept.artworkUrl) ?? safeArtwork(found.artworkUrl ?? null),
  };
}

function safeArtwork(url: string | null): string | null {
  return url !== null && onArtworkHost(url) ? new URL(url).toString() : null;
}

/** Of the ISRCs in the JSON list `?1`, the bop of the first that has one. */
const FIRST_OWNER =
  "bop_by_isrc.bop_id AS bop_id FROM json_each(?1) AS listed JOIN bop_by_isrc ON bop_by_isrc.isrc = listed.value ORDER BY listed.key LIMIT 1";

/**
 * The ISRC row is what makes two pastes of one song one bop; the track and pasted-link rows are
 * shortcuts, written after the bop's object, so a lost one only means the next paste falls through
 * to the ISRC. That's why a failed shortcut write is logged and doesn't fail the operation.
 */
function bopIndex(db: D1Database, log: Log) {
  const idBy = async (sql: string, ...args: readonly string[]): Promise<string | null> =>
    (
      await db
        .prepare(sql)
        .bind(...args)
        .first<{ bop_id: string }>()
    )?.bop_id ?? null;

  return {
    idByIsrcs: (isrcs: readonly string[]) => idBy(`SELECT ${FIRST_OWNER}`, JSON.stringify(isrcs)),
    idByTrack: (musicApp: MusicAppId, trackId: string) =>
      idBy("SELECT bop_id FROM bop_by_track WHERE music_app = ? AND track_id = ?", musicApp, trackId),
    idByPastedLink: (link: string) => idBy("SELECT bop_id FROM bop_by_pasted_link WHERE link = ?", link),

    /**
     * The bop of the first of `isrcs` already claimed, or else `id`; every one not yet claimed goes
     * to that bop. One batch is one transaction, so two pastes claiming the same song's ISRCs at the
     * same moment can't each take some of them: the later one finds the earlier one's bop.
     */
    async claimIsrcs(isrcs: readonly string[], id: string): Promise<string> {
      const list = JSON.stringify(isrcs);
      const [, owner] = await db.batch<{ bop_id: string }>([
        db
          .prepare(
            `INSERT INTO bop_by_isrc (isrc, bop_id) SELECT value, COALESCE((SELECT ${FIRST_OWNER}), ?2) FROM json_each(?1) WHERE true ON CONFLICT (isrc) DO NOTHING`,
          )
          .bind(list, id),
        db.prepare(`SELECT ${FIRST_OWNER}`).bind(list),
      ]);
      const bopId = owner?.results[0]?.bop_id;
      if (bopId === undefined) throw new Error("The index holds none of the ISRCs it just claimed");
      return bopId;
    },

    /** A track already leading to a bop stays with it; a pasted link moves to the bop it was last found or made from. */
    async add(id: string, links: readonly MusicAppLink[], pastedLinks: readonly string[]): Promise<void> {
      const statements = [
        ...links
          .filter((link) => isRealMatch(link.match) && link.trackId !== null)
          .map((link) =>
            db
              .prepare("INSERT INTO bop_by_track (music_app, track_id, bop_id) VALUES (?, ?, ?) ON CONFLICT DO NOTHING")
              .bind(link.musicApp, link.trackId, id),
          ),
        ...[...new Set(pastedLinks)].map((link) =>
          db
            .prepare(
              "INSERT INTO bop_by_pasted_link (link, bop_id) VALUES (?, ?) ON CONFLICT (link) DO UPDATE SET bop_id = excluded.bop_id",
            )
            .bind(link, id),
        ),
      ];
      if (statements.length === 0) return;
      try {
        await db.batch(statements);
      } catch (error) {
        log({ event: "index_write_failed", id, error: describe(error) });
      }
    },
  };
}
