/**
 * InnerTube, the private API behind music.youtube.com: the YouTube Music finder's fallback once the
 * Data API's searches of the day are used up. Unofficial, OK'd by the owner for this fallback alone
 * (#78). The request shape, field paths and costs were measured from a deployed Worker in #90.
 */
import { NotAnswered } from "../lib/errors";
import { ask } from "../lib/http";
import { field } from "../lib/json";
import { pickBestMatch, titleForSearch } from "../lib/normalize";
import type { MusicAppLink } from "@boppin/bop";
import type { Candidate, Fetcher, TrackMeta } from "../types";

/** The Worker secret that turns the fallback on when it is `on`: set or deleted without a deploy. */
export const INNERTUBE_SWITCH = "YOUTUBE_INNERTUBE";

const SEARCH = "https://music.youtube.com/youtubei/v1/search?prettyPrint=false";
// The version isn't checked strictly: a year-old one got the same answer (#90).
const CLIENT = { clientName: "WEB_REMIX", clientVersion: "1.20261122.17.00", hl: "en", gl: "DE" };
/** The "Songs" filter: only art tracks, the uploads of an "Artist - Topic" channel. */
const SONGS_FILTER = "EgWKAQIIAWoMEA4QChADEAQQCRAF";
/** The Topic rule of the official search, as InnerTube marks an art track. */
const ART_TRACK = "MUSIC_VIDEO_TYPE_ATV";
/** Answers measured 98 to 300 kB. */
const READ_LIMIT_BYTES = 1024 * 1024;
const BLOCKED = [403, 429];
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/u;
const LENGTH = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/u;

type Unusable = { kind: "unusable"; reason: string };
type SongsRead = { kind: "songs"; songs: Candidate[] } | Unusable;
type ItemRead = { kind: "song"; song: Candidate } | { kind: "not an art track" } | { kind: "unreadable" };

const unusable = (reason: string): Unusable => ({ kind: "unusable", reason });

/**
 * One call, by name: the ISRC as the query found the wrong song or none (#90). Throws `NotAnswered`
 * when InnerTube blocks the call, and when its answer is in a shape boppin doesn't know, logged as
 * `innertube_unusable_answer`: a format change then neither fails every look nor keeps the bop from
 * being searched again for 30 days (owner decision, 2026-11-26, #152). Throws any other error when
 * the call gets no answer.
 */
export async function findInnerTubeLink(
  fetcher: Fetcher,
  details: TrackMeta,
  log: (entry: Record<string, unknown>) => void,
): Promise<MusicAppLink | null> {
  const answer = await ask(fetcher, SEARCH, {
    label: "InnerTube search",
    read: { maxBytes: READ_LIMIT_BYTES },
    json: {
      context: { client: CLIENT },
      query: `${details.artist} ${titleForSearch(details.title)}`,
      params: SONGS_FILTER,
    },
    headers: { "User-Agent": "Mozilla/5.0" },
    refuses: BLOCKED,
  });
  if (answer.kind === "refused") {
    log({ event: "youtube_refused", finder: "youtube", call: "InnerTube search", status: answer.status });
    throw new NotAnswered(answer.error.message);
  }
  if (answer.kind !== "answered") throw answer.error;
  const read = answer.body === null ? unusable("too long") : readSongs(answer.body);
  if (read.kind === "unusable") {
    log({ event: "innertube_unusable_answer", finder: "youtube", reason: read.reason });
    throw new NotAnswered(`InnerTube's answer is unusable: ${read.reason}`);
  }
  const best = pickBestMatch(details, read.songs);
  return best === null ? null : { musicApp: "youtube", trackId: best.trackId, url: best.url, match: "fuzzy" };
}

function readSongs(text: string): SongsRead {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return unusable("not JSON");
  }
  const sections = path(
    body,
    "contents",
    "tabbedSearchResultsRenderer",
    "tabs",
    "0",
    "tabRenderer",
    "content",
    "sectionListRenderer",
    "contents",
  );
  if (!Array.isArray(sections)) return unusable("no section list");
  const items = sections.flatMap((section) => {
    const contents = path(section, "musicShelfRenderer", "contents");
    return Array.isArray(contents) ? contents : [];
  });
  if (items.length === 0)
    return sections.some((section) => isNoResults(section)) ? { kind: "songs", songs: [] } : unusable("no song shelf");
  const read = items.map((item) => readItem(field(item, "musicResponsiveListItemRenderer")));
  // One odd item mustn't hide a good one further down; only a list with none readable has changed.
  if (read.every((item) => item.kind === "unreadable")) return unusable("no readable song");
  return { kind: "songs", songs: read.flatMap((item) => (item.kind === "song" ? [item.song] : [])) };
}

/** A search with no hits answers a "No results for ..." message in place of the shelf. */
function isNoResults(section: unknown): boolean {
  const contents = path(section, "itemSectionRenderer", "contents");
  return Array.isArray(contents) && contents.some((item) => field(item, "messageRenderer") !== undefined);
}

function readItem(item: unknown): ItemRead {
  const id = path(item, "playlistItemData", "videoId");
  const columns = field(item, "flexColumns");
  const title = Array.isArray(columns) ? columnText(columns[0]) : null;
  const byline = Array.isArray(columns) ? columnText(columns[1]) : null;
  if (typeof id !== "string" || !VIDEO_ID.test(id) || title === null || byline === null) return { kind: "unreadable" };
  // Artist • album • length; a song without an album has two parts.
  const parts = byline.split(" • ");
  const length = LENGTH.exec(parts.at(-1)!);
  if (parts.length < 2 || length === null) return { kind: "unreadable" };
  const type = path(
    item,
    "overlay",
    "musicItemThumbnailOverlayRenderer",
    "content",
    "musicPlayButtonRenderer",
    "playNavigationEndpoint",
    "watchEndpoint",
    "watchEndpointMusicSupportedConfigs",
    "watchEndpointMusicConfig",
    "musicVideoType",
  );
  if (typeof type !== "string") return { kind: "unreadable" };
  if (type !== ART_TRACK) return { kind: "not an art track" };
  const [, hours = "0", minutes, seconds] = length;
  return {
    kind: "song",
    song: {
      trackId: id,
      url: `https://music.youtube.com/watch?v=${id}`,
      title,
      artist: parts[0]!,
      album: parts.length > 2 ? parts.slice(1, -1).join(" • ") : null,
      durationMs: ((Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000,
      artworkUrl: null,
      isrc: null,
    },
  };
}

function path(value: unknown, ...keys: string[]): unknown {
  return keys.reduce((inside, key) => field(inside, key), value);
}

/** A column's text comes in runs, split where a part of it links somewhere. */
function columnText(column: unknown): string | null {
  const list = path(column, "musicResponsiveListItemFlexColumnRenderer", "text", "runs");
  if (!Array.isArray(list)) return null;
  const texts = list.map((run) => field(run, "text"));
  return texts.every((text) => typeof text === "string") && texts.length > 0 ? texts.join("") : null;
}
