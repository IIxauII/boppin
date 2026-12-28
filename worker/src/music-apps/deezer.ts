import { onArtworkHost } from "@boppin/catalog";
import { asIsrc, refused, type TrackOf, deezerLinks } from "@boppin/paste";
import { musicAppNotAnswering, noSongAt, ThrottledError } from "../http/errors";
import { ask, bodyOf, retryAfterSeconds } from "../http/http";
import { field, list, text } from "../lib/json";
import type { Log } from "../lib/log";
import { ThrottleGate } from "../http/throttle-gate";
import { canMatchFuzzily, pickBestMatch, titleForSearch } from "../matching/normalize";
import type { Finder, FoundDetails } from "./finder-types";
import type { MusicAppLink } from "@boppin/bop";
import type { Candidate, Fetcher, SharedCache, TrackMeta } from "../lib/types";
import { asLink } from "./music-app-links";

export function deezerLook(fetcher: Fetcher): DeezerLook {
  return {
    async source(track) {
      const song = await getTrack(fetcher, track.id).catch(refuseThrottled);
      return { meta: song, link: sourceLink(song, track.id) };
    },
    isrc: (isrc) => pastedIsrc(fetcher, isrc),
    byIsrc: async (isrc) => (await getByIsrc(fetcher, isrc))?.song ?? null,
    findRealLink: (details) => findRealLink(fetcher, details),
  };
}

function refuseThrottled(error: unknown): never {
  if (error instanceof ThrottledError) throw musicAppNotAnswering();
  throw error;
}

export interface DeezerLook {
  readonly source: (track: TrackOf<"deezer">) => Promise<{ readonly meta: TrackMeta; readonly link: MusicAppLink }>;
  readonly isrc: (
    isrc: string,
  ) => Promise<{ readonly track: TrackOf<"deezer">; readonly meta: TrackMeta; readonly link: MusicAppLink }>;
  readonly byIsrc: (isrc: string) => Promise<Candidate | null>;
  readonly findRealLink: (
    details: TrackMeta,
  ) => Promise<{ readonly link: MusicAppLink; readonly details: FoundDetails } | null>;
}

async function pastedIsrc(fetcher: Fetcher, isrc: string): ReturnType<DeezerLook["isrc"]> {
  const song = (await getByIsrc(fetcher, isrc).catch(refuseThrottled))?.song ?? null;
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
    // A search hit has no country list, so only the twin's own track answer says whether it is playable.
    if (best !== null && (exact === null || (await lookTrack(fetcher, best.trackId))?.playable === true))
      hit = { candidate: best, match: "fuzzy" };
  }
  if (hit === null && exact !== null) hit = { candidate: exact.song, match: "isrc" };
  const link = hit === null ? null : asLink("deezer", hit.candidate, hit.match);
  if (hit === null || link === null) return null;
  const { isrc, title, artist, album, durationMs, artworkUrl } = hit.candidate;
  return { link, details: { isrc, title, artist, album, durationMs, artworkUrl } };
}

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

export interface DeezerGate {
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

export function watchDeezer(
  fetcher: Fetcher,
  gate: DeezerGate,
  deps: { readonly now: () => number; readonly log: Log },
): Fetcher {
  return async (url, init) => {
    // Nothing may be awaited before this: a line stamps its gap from when the request goes out (`LineTurn`).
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

/** Deezer's API errors page lists QUOTA as code 4, and it comes with a 200, not a 429. */
const QUOTA = 4;
const QUOTA_RETRY_AFTER_SECONDS = 60;
const QUOTA_ERROR_MAX_BYTES = 512;
const OPEN_BRACE = 0x7b;

/** A copy leaves the answer for the caller, and stopping early keeps normal answers off the JSON parser. */
async function isQuotaError(response: Response): Promise<boolean> {
  const copy = bodyOf(response.clone());
  if (copy === null) return false;
  const reader = copy.getReader();
  const decoder = new TextDecoder();
  let body = "";
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength === 0) continue;
      if (bytes === 0 && value[0] !== OPEN_BRACE) return false;
      bytes += value.byteLength;
      if (bytes > QUOTA_ERROR_MAX_BYTES) return false;
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    if (!body.startsWith('{"error"')) return false;
    return field(JSON.parse(body), "error", "code") === QUOTA;
  } catch {
    return false;
  } finally {
    await reader.cancel().catch(() => {});
  }
}

function isError(body: unknown): boolean {
  return field(body, "error") !== undefined;
}

interface TrackAnswer {
  readonly song: Candidate;
  /** From the country list: Deezer's `readable` follows the country the request leaves from, the Worker's. */
  readonly playable: boolean;
}

function toCandidate(track: unknown): Candidate | null {
  const id = field(track, "id");
  if (typeof id !== "number" && typeof id !== "string") return null;
  const duration = field(track, "duration");
  const readable = field(track, "readable");
  const rawIsrc = text(field(track, "isrc"));
  return {
    trackId: String(id),
    url: `https://www.deezer.com/track/${id}`,
    title: text(field(track, "title")) ?? "",
    artist: text(field(track, "artist", "name")) ?? "",
    album: text(field(track, "album", "title")),
    durationMs: typeof duration === "number" && duration > 0 ? duration * 1000 : null,
    artworkUrl: text(field(track, "album", "cover_xl")) ?? text(field(track, "album", "cover_big")),
    isrc: rawIsrc === null ? null : asIsrc(rawIsrc),
    readable: typeof readable === "boolean" ? readable : undefined,
  };
}

/** Deezer answers errors with HTTP 200 and an `error` object, so both are checked. */
async function call(fetcher: Fetcher, path: string): Promise<unknown> {
  const answer = await ask(fetcher, `${API}${path}`, { label: "Deezer", read: "json", refuses: [429] });
  if (answer.kind === "refused") throw new ThrottledError("Deezer", answer.status, answer.retryAfterSeconds);
  if (answer.kind !== "answered") throw answer.error;
  const { body } = answer;
  const code = field(body, "error", "code");
  if (code === QUOTA) throw new ThrottledError("Deezer", 200, QUOTA_RETRY_AFTER_SECONDS);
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
  readonly link: string;
  readonly isrc: string | null;
  readonly title: string;
  readonly artist: string;
  readonly album: string | null;
  /** 250 px, sharp as a 44 px cover at 2x density and more. */
  readonly cover: string | null;
}

function safeCover(url: string | null): string | null {
  return url !== null && onArtworkHost(url) ? new URL(url).toString() : null;
}

export async function searchSongs(fetcher: Fetcher, words: string, limit: number): Promise<SongHit[]> {
  // The ID becomes the link a pick posts back, so only a plain number makes a hit.
  return (await searchTracks(fetcher, words, limit)).flatMap((track) => {
    const song = toCandidate(track);
    if (song === null || !/^\d+$/u.test(song.trackId)) return [];
    const { trackId, isrc, title, artist, album } = song;
    const cover = safeCover(text(field(track, "album", "cover_medium")));
    return [{ link: deezerLinks.canonical(trackId), isrc, title, artist, album, cover }];
  });
}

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
