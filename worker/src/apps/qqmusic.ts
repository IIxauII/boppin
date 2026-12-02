/**
 * How boppin reaches QQ Music: its song detail call, keyless and unofficial. The owner allowed that
 * unofficial route for QQ Music alone, because its song pages answer boppin with an 8-byte stub and
 * its official search needs a QQ Music account.
 */
import { PasteError, musicServiceNotAnswering } from "../lib/errors";
import { ask } from "../lib/http";
import { describe, log } from "../lib/log";
import { artistsMatch, canMatchFuzzily, isFuzzyMatch, sameLiteralTitle, titleForSearch, titlesMatch } from "../lib/normalize";
import type { LinkUrl } from "../lib/link-url";
import type { QueuedFinder } from "../real-links";
import type { SourceAppLinks, TrackOf } from "../source-apps";
import type { AppLink } from "@boppin/bop";
import type { Candidate, Fetcher, TrackMeta } from "../types";

const HOSTS = new Set(["y.qq.com", "i.y.qq.com"]);
const OTHER_PAGES = new Set(["albumDetail", "singer", "playlist", "mv"]);

/** A song's `mid`, not its numeric `songid`: the detail call takes the mid. */
function isQqMusicMid(value: string): boolean {
  return /^[0-9A-Za-z]{14}$/.test(value);
}

function midIn({ host, segments, url }: LinkUrl): string | null {
  if (host === "i.y.qq.com") return segments.join("/") === "v8/playsong.html" ? url.searchParams.get("songmid") : null;
  const [prefix, site, type, mid] = segments;
  return prefix === "n" && (site === "ryqq_v2" || site === "ryqq") && type === "songDetail" ? (mid ?? null) : null;
}

/** QQ Music's share links aren't taken as short links. */
export const qqMusicLinks: SourceAppLinks = {
  read(link) {
    if (!HOSTS.has(link.host)) return null;
    const mid = midIn(link);
    if (mid !== null && isQqMusicMid(mid)) return { kind: "track", id: mid };
    const { segments } = link;
    return segments[0] === "n" && segments[2] !== undefined && OTHER_PAGES.has(segments[2]) ? { kind: "other-page" } : { kind: "no-song" };
  },
  canonical: (mid) => `https://y.qq.com/n/ryqq_v2/songDetail/${mid}`,
};

export function qqMusicLook(fetcher: Fetcher, log: (entry: Record<string, unknown>) => void): QqMusicLook {
  return {
    async source(track) {
      const read = await readQqMusicSong(fetcher, track.id);
      if (read.kind !== "found") {
        log({ event: "qqmusic_read_failed", mid: track.id, reason: whyNoSong(read) });
        if (read.kind === "missing") throw new PasteError("not_found", "QQ Music doesn't have a song at that link.");
        throw musicServiceNotAnswering();
      }
      const { providerId, url, ...meta } = read.song;
      return { meta, link: { provider: "qqmusic", providerId, url, match: "source" } };
    },
  };
}

export interface QqMusicLook {
  source(track: TrackOf<"qqmusic">): Promise<{ meta: TrackMeta; link: AppLink }>;
}

/**
 * `unusable`: QQ Music answered, but not with something boppin can read (a changed shape, a
 * non-zero code, a block). `failed`: no answer came (a timeout, a network error, an HTTP error).
 */
export type SongRead = { kind: "found"; song: Candidate } | { kind: "missing" } | Unusable | Failed;

type Unusable = { kind: "unusable"; reason: string };
type Failed = { kind: "failed"; reason: string };
type QqMusicAnswer = { kind: "answered"; body: unknown } | Unusable | Failed;

const DETAIL = "https://u.y.qq.com/cgi-bin/musicu.fcg";
const SEARCH = "https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg";
const NO_SUCH_SONG = 404;
const SHAPE_CHANGED: Unusable = { kind: "unusable", reason: "changed shape" };
/** Neither is documented: QQ Music's calls are unofficial, so these are taken as a block. */
const BLOCKED = [403, 429];

/** For a pasted song or a search hit. A read never throws. */
export async function readQqMusicSong(fetcher: Fetcher, mid: string): Promise<SongRead> {
  // The mid becomes part of the song's link.
  if (!isQqMusicMid(mid)) return { kind: "unusable", reason: "malformed mid" };
  const data = JSON.stringify({ songinfo: { module: "music.pf_song_detail_svr", method: "get_song_detail_yqq", param: { song_mid: mid } } });
  const answer = await askQqMusic(fetcher, `${DETAIL}?data=${encodeURIComponent(data)}`, "QQ Music");
  if (answer.kind !== "answered") return answer;
  const songinfo = field(answer.body, "songinfo");
  const songCode = field(songinfo, "code");
  if (songCode === NO_SUCH_SONG) return { kind: "missing" };
  if (songCode !== 0) return typeof songCode === "number" ? { kind: "unusable", reason: `songinfo code ${songCode}` } : SHAPE_CHANGED;
  const song = toCandidate(field(field(songinfo, "data"), "track_info"), mid);
  return song === null ? SHAPE_CHANGED : { kind: "found", song };
}

function whyNoSong(read: Exclude<SongRead, { kind: "found" }>): string {
  return read.kind === "missing" ? `songinfo code ${NO_SUCH_SONG}` : read.reason;
}

/** Both calls answer `code` 0 when they answer at all. */
async function askQqMusic(fetcher: Fetcher, url: string, label: string): Promise<QqMusicAnswer> {
  const answer = await ask(fetcher, url, { label, read: "json", refuses: BLOCKED });
  if (answer.kind === "refused") return { kind: "unusable", reason: `blocked (${answer.status})` };
  if (answer.kind !== "answered") {
    // A 200 that isn't JSON is the answer's shape changing, not QQ Music failing to answer.
    const unreadable = answer.kind === "failed" && answer.status !== null && answer.status >= 200 && answer.status < 300;
    return unreadable ? SHAPE_CHANGED : { kind: "failed", reason: describe(answer.error) };
  }
  const code = field(answer.body, "code");
  if (code !== 0) return typeof code === "number" ? { kind: "unusable", reason: `code ${code}` } : SHAPE_CHANGED;
  return answer;
}

interface SearchHit {
  mid: string;
  title: string;
  artist: string;
}

/**
 * The suggestion search gives no album or length, so the best hit on title and artist is read in
 * detail and judged on the usual rule: two calls at most. An unusable answer finds nothing, so a
 * block or a changed shape doesn't make every look fail and come back ten minutes later.
 *
 * Throws when a call gets no answer.
 */
export async function findQqMusicLink(fetcher: Fetcher, details: TrackMeta, log: (entry: Record<string, unknown>) => void): Promise<AppLink | null> {
  const key = `${details.artist} ${titleForSearch(details.title)}`.trim();
  const answer = await askQqMusic(fetcher, `${SEARCH}?key=${encodeURIComponent(key)}&format=json`, "QQ Music search");
  if (answer.kind === "failed") throw new Error(answer.reason);
  const hits = answer.kind === "answered" ? searchHits(answer.body) : answer;
  if (!Array.isArray(hits)) {
    log({ event: "qqmusic_unusable_answer", call: "search", reason: hits.reason });
    return null;
  }
  const hit = bestHit(details, hits);
  if (hit === null) return null;
  const read = await readQqMusicSong(fetcher, hit.mid);
  if (read.kind === "failed") throw new Error(read.reason);
  if (read.kind !== "found") {
    log({ event: "qqmusic_unusable_answer", call: "detail", mid: hit.mid, reason: whyNoSong(read) });
    return null;
  }
  return isFuzzyMatch(details, read.song) ? { provider: "qqmusic", providerId: read.song.providerId, url: read.song.url, match: "fuzzy" } : null;
}

/** Only one hit is read, so "Song" must not read "Song (Remastered)" when both are hits. */
function bestHit(details: TrackMeta, hits: readonly SearchHit[]): SearchHit | null {
  const plausible = hits.filter((hit) => titlesMatch(details.title, hit.title) && artistsMatch(details.artist, hit.artist));
  return plausible.find((hit) => sameLiteralTitle(details.title, hit.title)) ?? plausible[0] ?? null;
}

function searchHits(body: unknown): SearchHit[] | Unusable {
  const items = field(field(field(body, "data"), "song"), "itemlist");
  if (!Array.isArray(items)) return SHAPE_CHANGED;
  const hits: SearchHit[] = [];
  for (const item of items) {
    const mid = text(field(item, "mid"));
    const title = text(field(item, "name"));
    const artist = text(field(item, "singer"));
    if (mid === null || title === null || artist === null) return SHAPE_CHANGED;
    hits.push({ mid, title, artist });
  }
  return hits;
}

/** The answer is QQ Music's to change, so every step into it is checked. */
function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function toCandidate(track: unknown, mid: string): Candidate | null {
  const title = text(field(track, "name"));
  const singers = field(track, "singer");
  const album = field(track, "album");
  const interval = field(track, "interval");
  if (title === null || !Array.isArray(singers) || typeof album !== "object" || album === null || typeof interval !== "number") return null;
  const names = singers.map((singer) => text(field(singer, "name"))).filter((name) => name !== null);
  if (names.length === 0) return null;
  const albumMid = text(field(album, "mid"));
  return {
    providerId: mid,
    url: qqMusicLinks.canonical(mid),
    title,
    // Joined as Spotify's and Apple Music's artists are.
    artist: names.join(", "),
    album: text(field(album, "name")),
    durationMs: interval > 0 ? interval * 1000 : null,
    artworkUrl: albumMid === null ? null : `https://y.gtimg.cn/music/photo_new/T002R300x300M000${albumMid}.jpg`,
    isrc: null,
  };
}

/**
 * QQ Music's suggestion search and song detail calls are unofficial, OK'd by the owner for QQ Music
 * alone (#87, #125). Its line's gap keeps the two calls of each ask to about one a second.
 */
export const qqMusicFinder: QueuedFinder = {
  name: "qqmusic",
  apps: ["qqmusic"],
  secrets: [],
  canRun: canMatchFuzzily,
  queued: {
    gapMs: 2000,
    // Another try would make more than the two calls a look may make. A failed look's re-check
    // asks again.
    tries: 1,
    // As for MusicBrainz: a failed look's re-check 10 minutes later would get the same answer.
    askAgainAfterMs: 20 * 60 * 60 * 1000,
  },
  async ask(details, fetcher) {
    const link = await findQqMusicLink(fetcher, details, log);
    return link === null ? [] : [link];
  },
};
