/**
 * How boppin reaches MusicBrainz: one ISRC lookup with the recordings' URL relationships, and a
 * recording search by name for a paste without an ISRC. Only recording-level links point at the
 * track; the lookup's own `inc=url-rels` gives no others, and a recording's links to an album or
 * artist page are dropped by shape.
 */
import { ask } from "../lib/http";
import { DURATION_TOLERANCE_MS, isFuzzyMatch, titleForSearch } from "../lib/normalize";
import type { QueuedFinder } from "../real-links";
import { type MusicAppId, onMusicAppHost } from "@boppin/catalog";
import { anyCase, linkUrl, readTrackLink, SOURCE_MUSIC_APP_IDS, type TrackRef } from "@boppin/paste";
import type { MusicAppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "../types";

export interface MusicBrainzRecording {
  readonly lengthMs: number | null;
  readonly links: readonly MusicAppLink[];
}

export type MusicBrainzAnswer =
  | { readonly kind: "answered"; readonly recordings: readonly MusicBrainzRecording[] }
  | { readonly kind: "failed"; readonly error: Error };

export async function askMusicBrainz(fetcher: Fetcher, isrc: string): Promise<MusicBrainzAnswer> {
  const url = `https://musicbrainz.org/ws/2/isrc/${encodeURIComponent(isrc)}?inc=url-rels&fmt=json`;
  const answer = await ask(fetcher, url, { label: "MusicBrainz", read: "json" });
  if (answer.kind === "missing") return { kind: "answered", recordings: [] };
  if (answer.kind !== "answered") return { kind: "failed", error: answer.error };
  const recordings = readRecordings(answer.body);
  return recordings === null
    ? { kind: "failed", error: new Error("MusicBrainz answered something other than an ISRC lookup") }
    : { kind: "answered", recordings };
}

/** The search needs a title, an artist and a length: without the length its answers can't be told apart. */
export function canSearchMusicBrainz(details: TrackMeta): boolean {
  return details.title.length > 0 && firstArtist(details.artist).length > 0 && details.durationMs !== null;
}

/** Each recording carries every release it is on, so a hit's answer runs to hundreds of kilobytes. */
const SEARCH_MAX_BYTES = 4 * 1024 * 1024;

/**
 * The ISRCs of the recording a search on the details picks, as MusicBrainz lists them: empty when
 * none fits, as without a length none can (`canSearchMusicBrainz`). Throws when the call fails, with
 * the status kept (`AnsweredError`) for the line to retry a busy answer.
 */
export async function searchMusicBrainz(details: TrackMeta, fetcher: Fetcher): Promise<readonly string[]> {
  const { durationMs } = details;
  if (durationMs === null) return [];
  const query = `recording:"${phrase(titleForSearch(details.title))}" AND artist:"${phrase(firstArtist(details.artist))}" AND dur:[${durationMs - DURATION_TOLERANCE_MS} TO ${durationMs + DURATION_TOLERANCE_MS}]`;
  const url = `https://musicbrainz.org/ws/2/recording?query=${encodeURIComponent(query)}&fmt=json&limit=25`;
  const answer = await ask(fetcher, url, { label: "MusicBrainz", read: { maxBytes: SEARCH_MAX_BYTES } });
  if (answer.kind !== "answered") throw answer.error;
  if (answer.body === null) throw new Error(`MusicBrainz answered more than ${SEARCH_MAX_BYTES} bytes`);
  const recordings = readSearch(JSON.parse(answer.body) as unknown);
  if (recordings === null) throw new Error("MusicBrainz answered something other than a recording search");
  return pickByName(details, recordings)?.isrcs ?? [];
}

interface FoundRecording {
  readonly meta: TrackMeta;
  readonly disambiguation: string;
  readonly isrcs: readonly string[];
  readonly releases: number;
}

const LIVE = anyCase(/\blive\b/u);

/** Among the fuzzy matches that aren't a live take: one with ISRCs, then the one on the most releases. */
function pickByName(details: TrackMeta, recordings: readonly FoundRecording[]): FoundRecording | null {
  const rank = (recording: FoundRecording) => (recording.isrcs.length > 0 ? 1_000_000 : 0) + recording.releases;
  let best: FoundRecording | null = null;
  for (const recording of recordings) {
    if (LIVE.test(recording.disambiguation) || !isFuzzyMatch(details, recording.meta)) continue;
    if (best === null || rank(recording) > rank(best)) best = recording;
  }
  return best;
}

function readSearch(body: unknown): FoundRecording[] | null {
  if (!isObject(body) || !Array.isArray(body.recordings)) return null;
  return body.recordings.filter(isObject).map((recording) => ({
    meta: {
      title: typeof recording.title === "string" ? recording.title : "",
      artist: credit(recording["artist-credit"]),
      album: null,
      durationMs: typeof recording.length === "number" && recording.length > 0 ? recording.length : null,
      artworkUrl: null,
      isrc: null,
    },
    disambiguation: typeof recording.disambiguation === "string" ? recording.disambiguation : "",
    isrcs: Array.isArray(recording.isrcs)
      ? [
          ...new Set(
            recording.isrcs
              .filter((isrc): isrc is string => typeof isrc === "string")
              .map((isrc) => isrc.toUpperCase()),
          ),
        ]
      : [],
    releases: Array.isArray(recording.releases) ? recording.releases.length : 0,
  }));
}

/** "Gotye feat. Kimbra", as the credit reads. */
function credit(names: unknown): string {
  if (!Array.isArray(names)) return "";
  return names
    .filter((one) => isObject(one))
    .map(
      (name) =>
        `${typeof name.name === "string" ? name.name : ""}${typeof name.joinphrase === "string" ? name.joinphrase : ""}`,
    )
    .join("")
    .trim();
}

const BETWEEN_NAMES = anyCase(/\s*(?:,|;|&|\+|\bfeat\b\.?|\bft\b\.?|\bfeaturing\b|\bwith\b|\bvs\b\.?)\s*/u);

/**
 * The credit's first name, spelled as given: a phrase the full credit on MusicBrainz holds too.
 * Unlike `splitArtists`, it keeps "AC/DC" whole.
 */
function firstArtist(artist: string): string {
  const names = artist.split(BETWEEN_NAMES);
  return names.map((name) => name.trim()).find((name) => name.length > 0) ?? "";
}

/** Inside a quoted Lucene phrase only a quote and a backslash mean anything. */
function phrase(text: string): string {
  return text.replaceAll(/["\\]/gu, (c) => `\\${c}`);
}

/**
 * One ISRC can carry several recordings (a remaster, a live take). Only the one closest to the bop's
 * length, within the fuzzy rule's tolerance, gives links; without a length, only a lone recording.
 * A real link is never replaced, so a wrong pick would stay for good.
 */
export function musicBrainzLinks(
  recordings: readonly MusicBrainzRecording[],
  durationMs: number | null,
): readonly MusicAppLink[] {
  return pick(recordings, durationMs)?.links ?? [];
}

function pick(recordings: readonly MusicBrainzRecording[], durationMs: number | null): MusicBrainzRecording | null {
  const [lone] = recordings;
  if (lone !== undefined && recordings.length === 1 && (durationMs === null || lone.lengthMs === null)) return lone;
  if (durationMs === null) return null;
  let best: MusicBrainzRecording | null = null;
  let bestOff = Infinity;
  for (const recording of recordings) {
    if (recording.lengthMs === null) continue;
    const off = Math.abs(recording.lengthMs - durationMs);
    if (off <= DURATION_TOLERANCE_MS && off < bestOff) {
      best = recording;
      bestOff = off;
    }
  }
  return best;
}

function readRecordings(body: unknown): MusicBrainzRecording[] | null {
  if (!isObject(body) || !Array.isArray(body.recordings)) return null;
  return body.recordings.filter(isObject).map((recording) => ({
    lengthMs: typeof recording.length === "number" && recording.length > 0 ? recording.length : null,
    links: linksOf(recording.relations),
  }));
}

function linksOf(relations: unknown): MusicAppLink[] {
  const links = new Map<MusicAppId, MusicAppLink>();
  for (const relation of Array.isArray(relations) ? relations : []) {
    const resource = isObject(relation) && isObject(relation.url) ? relation.url.resource : null;
    const link = typeof resource === "string" ? trackLink(resource) : null;
    if (link !== null && !links.has(link.musicApp) && onMusicAppHost(link)) links.set(link.musicApp, link);
  }
  return [...links.values()];
}

/** An artist's own pages share the track page's `/<artist>/<name>` shape. */
const SOUNDCLOUD_ARTIST_PAGES = new Set([
  "sets",
  "tracks",
  "albums",
  "popular-tracks",
  "reposts",
  "likes",
  "followers",
  "following",
  "comments",
]);

type Shape = {
  readonly musicApp: MusicAppId;
  readonly hosts: readonly string[];
  readonly id: (url: URL) => string | null;
  readonly url: (id: string) => string;
};

const segments = (url: URL) => url.pathname.split("/").filter((part) => part.length > 0);
const ID = /^[A-Za-z0-9_-]+$/u;
const only = (value: string | null | undefined): string | null =>
  value !== undefined && value !== null && ID.test(value) ? value : null;

/** The track page of each music app boppin takes no paste from, and how boppin writes it. A source music app's link is read as a paste of it is (`@boppin/paste`). */
const TARGET_ONLY_SHAPES: readonly Shape[] = [
  {
    musicApp: "amazon",
    hosts: ["music.amazon.com", "music.amazon.de"],
    id: (url) => (segments(url)[0] === "tracks" && segments(url).length === 2 ? only(segments(url)[1]) : null),
    url: (id) => `https://music.amazon.com/tracks/${id}`,
  },
  {
    musicApp: "soundcloud",
    hosts: ["soundcloud.com", "www.soundcloud.com", "m.soundcloud.com"],
    id: (url) => {
      const [artist = null, name = null, ...more] = segments(url).map((part) => only(part));
      if (artist === null || name === null || more.length > 0 || SOUNDCLOUD_ARTIST_PAGES.has(name)) return null;
      return `${artist}/${name}`;
    },
    url: (id) => `https://soundcloud.com/${id}`,
  },
  {
    musicApp: "qobuz",
    hosts: ["open.qobuz.com"],
    id: (url) => {
      const [page, id, ...more] = segments(url);
      return page === "track" && id !== undefined && /^\d+$/u.test(id) && more.length === 0 ? id : null;
    },
    url: (id) => `https://open.qobuz.com/track/${id}`,
  },
];

export const MUSICBRAINZ_LINK_MUSIC_APPS: readonly MusicAppId[] = [
  ...SOURCE_MUSIC_APP_IDS,
  ...new Set(TARGET_ONLY_SHAPES.map((shape) => shape.musicApp)),
];

function trackLink(resource: string): MusicAppLink | null {
  if (!URL.canParse(resource)) return null;
  const url = new URL(resource);
  if (url.protocol !== "https:") return null;
  const track = readTrackLink(linkUrl(url));
  if (track !== null) {
    const written = songUrl(track);
    return written === null ? null : { musicApp: track.musicApp, trackId: track.id, url: written, match: "isrc" };
  }
  for (const shape of TARGET_ONLY_SHAPES) {
    if (!shape.hosts.includes(url.hostname)) continue;
    const id = shape.id(url);
    if (id !== null) return { musicApp: shape.musicApp, trackId: id, url: shape.url(id), match: "isrc" };
  }
  return null;
}

/** Apple Music's song page keeps the storefront an editor entered: the ID alone doesn't say which. YouTube's are all written for YouTube Music, the Catalog's music app. */
function songUrl(track: TrackRef): string | null {
  if (track.musicApp !== "apple") return track.canonical;
  return track.storefront === null ? null : `https://music.apple.com/${track.storefront}/song/${track.id}`;
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const TAKEN_IN_PASSING: ReadonlySet<MusicAppId> = new Set(["amazon", "soundcloud", "bandcamp", "qqmusic"]);

/**
 * Its one call gives the track links an editor added to the ISRC's recordings. MusicBrainz allows
 * one call a second per application, and Workers share their egress addresses.
 *
 * It seldom has an Amazon Music or SoundCloud link (#1's research), so a bop missing only those is
 * never queued or due for it: their links are taken when it is asked for another music app. So are
 * Bandcamp's and QQ Music's: nothing says how often it has them.
 */
export const musicBrainzFinder: QueuedFinder = {
  name: "musicbrainz",
  musicApps: MUSICBRAINZ_LINK_MUSIC_APPS.filter((musicApp) => !TAKEN_IN_PASSING.has(musicApp)),
  secrets: [],
  canRun: (details) => details.isrc !== null,
  queued: {
    gapMs: 1000,
    tries: 3,
    // A failed look's re-check comes 10 minutes later, and MusicBrainz's answer won't have changed.
    // A day's re-check asks again.
    askAgainAfterMs: 20 * 60 * 60 * 1000,
  },
  async ask(details, fetcher) {
    if (details.isrc === null) return [];
    const answer = await askMusicBrainz(fetcher, details.isrc);
    if (answer.kind === "failed") throw answer.error;
    return musicBrainzLinks(answer.recordings, details.durationMs);
  },
};
