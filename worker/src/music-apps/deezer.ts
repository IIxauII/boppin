/** How boppin reaches Deezer: its public API, without a key. */
import { refused, type TrackOf, deezerLinks } from "@boppin/paste";
import { noSongAt } from "../lib/errors";
import { ask, bodyOf, retryAfterSeconds } from "../lib/http";
import { field, list, text } from "../lib/json";
import type { Log } from "../lib/log";
import { ThrottleGate } from "../lib/throttle-gate";
import { canMatchFuzzily, pickBestMatch, titleForSearch } from "../lib/normalize";
import type { Finder, FoundDetails } from "../real-links";
import type { MusicAppLink } from "@boppin/bop";
import type { Candidate, Fetcher, SharedCache, TrackMeta } from "../types";
import { asLink } from "./music-app-links";

export function deezerLook(fetcher: Fetcher): DeezerLook {
  return {
    async source(track) {
      const song = await getTrack(fetcher, track.id);
      return { meta: song, link: sourceLink(song, track.id) };
    },
    isrc: (isrc) => pastedIsrc(fetcher, isrc),
    byIsrc: async (isrc) => (await getByIsrc(fetcher, isrc))?.song ?? null,
    findRealLink: (details) => findRealLink(fetcher, details),
  };
}

export interface DeezerLook {
  readonly source: (track: TrackOf<"deezer">) => Promise<{ readonly meta: TrackMeta; readonly link: MusicAppLink }>;
  readonly isrc: (
    isrc: string,
  ) => Promise<{ readonly track: TrackOf<"deezer">; readonly meta: TrackMeta; readonly link: MusicAppLink }>;
  /** Null when Deezer has no track with the ISRC. */
  readonly byIsrc: (isrc: string) => Promise<Candidate | null>;
  readonly findRealLink: (
    details: TrackMeta,
  ) => Promise<{ readonly link: MusicAppLink; readonly details: FoundDetails } | null>;
}

async function pastedIsrc(fetcher: Fetcher, isrc: string): ReturnType<DeezerLook["isrc"]> {
  const song = (await getByIsrc(fetcher, isrc))?.song ?? null;
  if (song === null) throw refused("isrcNotFound", { isrc });
  // The ID becomes part of a link and a database key, so a malformed answer is Deezer's failure, not a miss.
  if (!/^\d+$/u.test(song.trackId))
    throw new Error(`Deezer answered ISRC ${isrc} with track ID ${JSON.stringify(song.trackId)}`);
  const track: TrackOf<"deezer"> = {
    kind: "track",
    musicApp: "deezer",
    id: song.trackId,
    storefront: null,
    canonical: deezerLinks.canonical(song.trackId),
  };
  // The ISRC answer is the whole track, so the paste needs no second call to Deezer.
  return { track, meta: { ...(song as TrackMeta), isrc: song.isrc ?? isrc }, link: sourceLink(song, song.trackId) };
}

async function findRealLink(fetcher: Fetcher, details: TrackMeta): ReturnType<DeezerLook["findRealLink"]> {
  let exact: TrackAnswer | null = null;
  let hit: { candidate: Candidate; match: "isrc" | "fuzzy" } | null = null;
  if (details.isrc !== null) {
    exact = await getByIsrc(fetcher, details.isrc);
    if (exact?.playable === true) hit = { candidate: exact.song, match: "isrc" };
  }
  if (hit === null && canMatchFuzzily(details)) {
    const unplayable = exact?.song.trackId;
    const best = pickBestMatch(
      details,
      (await search(fetcher, details.artist, details.title)).filter((found) => found.trackId !== unplayable),
    );
    // An exact but unplayable ISRC hit loses only to a playable twin of the same recording. A search hit has no country list, so the twin's own track answer is read.
    if (best !== null && (exact === null || (await lookTrack(fetcher, best.trackId))?.playable === true))
      hit = { candidate: best, match: "fuzzy" };
  }
  if (hit === null && exact !== null) hit = { candidate: exact.song, match: "isrc" };
  const link = hit === null ? null : asLink("deezer", hit.candidate, hit.match);
  if (hit === null || link === null) return null;
  const { isrc, title, artist, album, durationMs, artworkUrl } = hit.candidate;
  return { link, details: { isrc, title, artist, album, durationMs, artworkUrl } };
}

/** The canonical link is safe: `id` was checked before (by the parser for a paste, by `isrc` for an ISRC). */
function sourceLink(song: Candidate, id: string): MusicAppLink {
  return (
    asLink("deezer", song, "source") ?? {
      musicApp: "deezer",
      trackId: id,
      url: deezerLinks.canonical(id),
      match: "source",
    }
  );
}

const API = "https://api.deezer.com";
const NO_DATA = 800;
const READERS_COUNTRY = "DE";
const GATE_KEY = "https://gate.boppin.invalid/deezer";

/**
 * Whether Deezer is throttling boppin. Only suggestions read it (#157): a submitted song search
 * still makes its one call, and pastes are untouched. One per isolate (see ThrottleGate).
 */
export interface DeezerGate {
  /** Never rejects. */
  readonly throttled: (now: number) => Promise<boolean>;
  readonly refused: (now: number, retryAfterSeconds: number) => Promise<void>;
}

export function deezerGate(sharedCache: () => SharedCache | null): DeezerGate {
  const gate = new ThrottleGate(GATE_KEY, sharedCache);
  return {
    throttled: async (now) => !(await gate.isOpen(now)),
    refused: (now, seconds) => gate.close(now, seconds),
  };
}

/**
 * Wraps the Worker's fetcher, so Deezer refusing a call closes the gate whichever path made it: a
 * paste, a finder, an ISRC source, a line's call or a song search. It only watches and never holds
 * a call back. It hands the request on before its first await, as a line's fetcher must (`LineBase`).
 */
export function watchDeezer(
  fetcher: Fetcher,
  gate: DeezerGate,
  deps: { readonly now: () => number; readonly log: Log },
): Fetcher {
  return async (url, init) => {
    const response = await fetcher(url, init);
    if (!url.startsWith(`${API}/`)) return response;
    const refusal = response.status === 429 ? "429" : response.ok && (await isQuotaError(response)) ? "quota" : null;
    if (refusal !== null) {
      const wait = retryAfterSeconds(response);
      deps.log({ event: "deezer_throttled", refusal, retryAfterSeconds: wait });
      await gate.refused(deps.now(), wait);
    }
    return response;
  };
}

/** Deezer's API errors page lists QUOTA as code 4. Unlike a 429, it comes as a 200. */
const QUOTA = 4;
const QUOTA_ERROR_MAX_BYTES = 512;

/**
 * Reads only the first chunk of a copy, so the caller still reads the whole answer and a track or a
 * search costs one short look: a quota error is a few dozen bytes.
 */
async function isQuotaError(response: Response): Promise<boolean> {
  const copy = bodyOf(response.clone());
  if (copy === null) return false;
  const reader = copy.getReader();
  try {
    const { value } = await reader.read();
    if (value === undefined || value.byteLength > QUOTA_ERROR_MAX_BYTES) return false;
    const head = new TextDecoder().decode(value);
    if (!head.startsWith('{"error"')) return false;
    return field(JSON.parse(head), "error", "code") === QUOTA;
  } catch {
    return false;
  } finally {
    await reader.cancel().catch(() => {});
  }
}

function isError(body: unknown): boolean {
  return field(body, "error") !== undefined;
}

/**
 * A track from its own answer, the only one with a country list. `playable` is read from that list:
 * `readable` follows the country the request leaves from, which is the Worker's and not the
 * reader's, and the list is the same from anywhere.
 */
interface TrackAnswer {
  readonly song: Candidate;
  readonly playable: boolean;
}

/** Null for a track without an ID. */
function toCandidate(track: unknown): Candidate | null {
  const id = field(track, "id");
  if (typeof id !== "number" && typeof id !== "string") return null;
  const duration = field(track, "duration");
  const readable = field(track, "readable");
  return {
    trackId: String(id),
    url: `https://www.deezer.com/track/${id}`,
    title: text(field(track, "title")) ?? "",
    artist: text(field(track, "artist", "name")) ?? "",
    album: text(field(track, "album", "title")),
    durationMs: typeof duration === "number" && duration > 0 ? duration * 1000 : null,
    artworkUrl: text(field(track, "album", "cover_xl")) ?? text(field(track, "album", "cover_big")),
    isrc: text(field(track, "isrc"))?.toUpperCase() ?? null,
    readable: typeof readable === "boolean" ? readable : undefined,
  };
}

/**
 * Deezer answers errors with HTTP 200 and an `error` object, so both layers are checked. A failed
 * request throws unchanged, so a network failure stays a music app failure, not a message for the user.
 */
async function call(fetcher: Fetcher, path: string): Promise<unknown> {
  const answer = await ask(fetcher, `${API}${path}`, { label: "Deezer", read: "json" });
  if (answer.kind !== "answered") throw answer.error;
  const { body } = answer;
  const code = field(body, "error", "code");
  if (isError(body) && code !== NO_DATA) {
    const message = text(field(body, "error", "message")) ?? "unknown";
    throw new Error(`Deezer error ${typeof code === "number" ? code : "?"}: ${message}`);
  }
  return body;
}

async function getTrack(fetcher: Fetcher, id: string): Promise<Candidate> {
  const answer = await lookTrack(fetcher, id);
  if (answer === null) throw noSongAt("deezer");
  return answer.song;
}

function lookTrack(fetcher: Fetcher, id: string): Promise<TrackAnswer | null> {
  return trackAt(fetcher, `/track/${encodeURIComponent(id)}`);
}

function getByIsrc(fetcher: Fetcher, isrc: string): Promise<TrackAnswer | null> {
  return trackAt(fetcher, `/track/isrc:${encodeURIComponent(isrc)}`);
}

async function trackAt(fetcher: Fetcher, path: string): Promise<TrackAnswer | null> {
  const body = await call(fetcher, path);
  if (isError(body)) return null;
  const song = toCandidate(body);
  if (song === null) throw new Error("Deezer answered a track without an ID");
  return { song, playable: list(field(body, "available_countries")).includes(READERS_COUNTRY) };
}

async function search(fetcher: Fetcher, artist: string, title: string): Promise<Candidate[]> {
  const tracks = await searchTracks(fetcher, `${artist} ${titleForSearch(title)}`.trim(), 15);
  return tracks.map((track) => toCandidate(track)).filter((song) => song !== null);
}

async function searchTracks(fetcher: Fetcher, query: string, limit: number): Promise<readonly unknown[]> {
  const body = await call(fetcher, `/search?q=${encodeURIComponent(query)}&limit=${limit}`);
  return isError(body) ? [] : list(field(body, "data"));
}

export interface SongHit {
  /** The track's Deezer link: what picking it pastes. */
  readonly link: string;
  readonly isrc: string | null;
  readonly title: string;
  readonly artist: string;
  readonly album: string | null;
  /** 250 px, sharp as a 44 px cover at 2x density and more. */
  readonly cover: string | null;
}

/** The words go to Deezer as typed, not split into an artist and a title. Throws when Deezer fails. */
export async function searchSongs(fetcher: Fetcher, words: string, limit: number): Promise<SongHit[]> {
  // The ID becomes the link a pick posts back, so only a plain number makes a hit.
  return (await searchTracks(fetcher, words, limit)).flatMap((track) => {
    const song = toCandidate(track);
    if (song === null || !/^\d+$/u.test(song.trackId)) return [];
    const { trackId, isrc, title, artist, album } = song;
    const cover = text(field(track, "album", "cover_medium"));
    return [{ link: deezerLinks.canonical(trackId), isrc, title, artist, album, cover }];
  });
}

/**
 * Deezer is the one music app that looks up an ISRC without a key. On a first look no source but Deezer
 * itself gives an ISRC, so its links are mostly `fuzzy`.
 */
export const deezerFinder: Finder = {
  name: "deezer",
  musicApps: ["deezer"],
  secrets: [],
  canRun: (details) => details.isrc !== null || canMatchFuzzily(details),
  async find(details, { deezer }) {
    const found = await deezer.findRealLink(details);
    return found === null ? { links: [], details: {} } : { links: [found.link], details: found.details };
  },
};
