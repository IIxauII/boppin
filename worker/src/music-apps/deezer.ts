/** How boppin reaches Deezer: its public API, without a key. */
import { refused, type TrackOf, deezerLinks } from "@boppin/paste";
import { noSongAt } from "../lib/errors";
import { ask, retryAfterSeconds } from "../lib/http";
import { ThrottleGate } from "../lib/throttle-gate";
import { canMatchFuzzily, pickBestMatch, titleForSearch } from "../lib/normalize";
import type { Finder, FoundDetails } from "../real-links";
import type { MusicAppLink } from "@boppin/bop";
import type { Candidate, Fetcher, TrackMeta } from "../types";
import { asLink } from "./music-app-links";

export function deezerLook(fetcher: Fetcher): DeezerLook {
  return {
    async source(track) {
      const song = await getTrack(fetcher, track.id);
      return { meta: song as TrackMeta, link: sourceLink(song, track.id) };
    },

    async isrc(isrc) {
      const song = (await getByIsrc(fetcher, isrc))?.song ?? null;
      if (song === null) throw refused("isrcNotFound", { isrc });
      // The ID becomes part of a link and a database key, so a malformed answer is Deezer's failure, not a miss.
      if (!/^\d+$/.test(song.trackId))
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
    },

    async byIsrc(isrc) {
      return (await getByIsrc(fetcher, isrc))?.song ?? null;
    },

    async findRealLink(details) {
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
    },
  };
}

export interface DeezerLook {
  source(track: TrackOf<"deezer">): Promise<{ meta: TrackMeta; link: MusicAppLink }>;
  isrc(isrc: string): Promise<{ track: TrackOf<"deezer">; meta: TrackMeta; link: MusicAppLink }>;
  /** Null when Deezer has no track with the ISRC. */
  byIsrc(isrc: string): Promise<Candidate | null>;
  findRealLink(details: TrackMeta): Promise<{ link: MusicAppLink; details: FoundDetails } | null>;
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
  throttled(now: number): Promise<boolean>;
  refused(now: number, retryAfterSeconds: number): Promise<void>;
}

export function deezerGate(sharedCache: () => Cache | null): DeezerGate {
  const gate = new ThrottleGate(GATE_KEY, sharedCache);
  return {
    throttled: async (now) => !(await gate.isOpen(now)),
    refused: (now, retryAfterSeconds) => gate.close(now, retryAfterSeconds),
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
  deps: { now(): number; log(entry: Record<string, unknown>): void },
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
  const reader = response.clone().body?.getReader();
  if (reader === undefined) return false;
  try {
    const { value } = await reader.read();
    if (value === undefined || value.byteLength > QUOTA_ERROR_MAX_BYTES) return false;
    const head = new TextDecoder().decode(value);
    if (!head.startsWith('{"error"')) return false;
    const body: unknown = JSON.parse(head);
    return isError(body) && body.error.code === QUOTA;
  } catch {
    return false;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

interface DeezerTrack {
  id: number;
  title: string;
  duration?: number;
  isrc?: string;
  link?: string;
  readable?: boolean;
  available_countries?: string[];
  artist?: { name?: string };
  album?: { title?: string; cover_xl?: string | null; cover_big?: string | null; cover_medium?: string | null };
}

interface DeezerError {
  error: { type?: string; message?: string; code?: number };
}

function isError(body: unknown): body is DeezerError {
  return typeof body === "object" && body !== null && "error" in body;
}

/**
 * A track from its own answer, the only one with a country list. `playable` is read from that list:
 * `readable` follows the country the request leaves from, which is the Worker's and not the
 * reader's, and the list is the same from anywhere.
 */
interface TrackAnswer {
  song: Candidate;
  playable: boolean;
}

function toCandidate(track: DeezerTrack): Candidate {
  return {
    trackId: String(track.id),
    url: `https://www.deezer.com/track/${track.id}`,
    title: track.title,
    artist: track.artist?.name ?? "",
    album: track.album?.title ?? null,
    durationMs: typeof track.duration === "number" && track.duration > 0 ? track.duration * 1000 : null,
    artworkUrl: track.album?.cover_xl ?? track.album?.cover_big ?? null,
    isrc: track.isrc !== undefined && track.isrc.length > 0 ? track.isrc.toUpperCase() : null,
    readable: track.readable,
  };
}

/**
 * Deezer answers errors with HTTP 200 and an `error` object, so both layers are checked. A failed
 * request throws unchanged, so a network failure stays a music app failure, not a message for the user.
 */
async function call(fetcher: Fetcher, path: string): Promise<unknown> {
  const answer = await ask(fetcher, `${API}${path}`, { label: "Deezer", read: "json" });
  if (answer.kind !== "answered") throw answer.error;
  const body = answer.body;
  if (isError(body) && body.error.code !== NO_DATA) {
    throw new Error(`Deezer error ${body.error.code ?? "?"}: ${body.error.message ?? "unknown"}`);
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
  const track = body as DeezerTrack;
  return {
    song: toCandidate(track),
    playable: Array.isArray(track.available_countries) && track.available_countries.includes(READERS_COUNTRY),
  };
}

async function search(fetcher: Fetcher, artist: string, title: string): Promise<Candidate[]> {
  return (await searchTracks(fetcher, `${artist} ${titleForSearch(title)}`.trim(), 15)).map(toCandidate);
}

async function searchTracks(fetcher: Fetcher, query: string, limit: number): Promise<DeezerTrack[]> {
  const body = await call(fetcher, `/search?q=${encodeURIComponent(query)}&limit=${limit}`);
  if (isError(body)) return [];
  const data = (body as { data?: DeezerTrack[] }).data;
  return Array.isArray(data) ? data : [];
}

export interface SongHit {
  /** The track's Deezer link: what picking it pastes. */
  link: string;
  isrc: string | null;
  title: string;
  artist: string;
  album: string | null;
  /** 250 px, sharp as a 44 px cover at 2x density and more. */
  cover: string | null;
}

/** The words go to Deezer as typed, not split into an artist and a title. Throws when Deezer fails. */
export async function searchSongs(fetcher: Fetcher, words: string, limit: number): Promise<SongHit[]> {
  // The ID becomes the link a pick posts back, so only a plain number makes a hit.
  return (await searchTracks(fetcher, words, limit))
    .filter((track) => /^\d+$/.test(String(track.id)))
    .map((track) => {
      const { isrc, title, artist, album } = toCandidate(track);
      return {
        link: deezerLinks.canonical(String(track.id)),
        isrc,
        title,
        artist,
        album,
        cover: track.album?.cover_medium ?? null,
      };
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
