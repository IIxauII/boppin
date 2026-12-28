import { type TrackOf, qqMusicLinks, isQqMusicMid } from "@boppin/paste";
import { musicAppNotAnswering, noSongAt } from "../http/errors";
import { ask } from "../http/http";
import { field, text } from "../lib/json";
import { describe, log, type Log } from "../lib/log";
import {
  artistsMatch,
  canMatchFuzzily,
  isFuzzyMatch,
  sameLiteralTitle,
  titleForSearch,
  titlesMatch,
} from "../matching/normalize";
import type { QueuedFinder } from "./finder-types";
import type { MusicAppLink } from "@boppin/bop";
import type { Candidate, Fetcher, TrackMeta } from "../lib/types";

export function qqMusicLook(fetcher: Fetcher, logTo: Log): QqMusicLook {
  return {
    async source(track) {
      const read = await readQqMusicSong(fetcher, track.id);
      if (read.kind !== "found") {
        logTo({ event: "qqmusic_read_failed", mid: track.id, reason: whyNoSong(read) });
        if (read.kind === "missing") throw noSongAt("qqmusic");
        throw musicAppNotAnswering();
      }
      const { trackId, url, ...meta } = read.song;
      return { meta, link: { musicApp: "qqmusic", trackId, url, match: "source" } };
    },
  };
}

export interface QqMusicLook {
  readonly source: (track: TrackOf<"qqmusic">) => Promise<{ readonly meta: TrackMeta; readonly link: MusicAppLink }>;
}

export type SongRead =
  | { readonly kind: "found"; readonly song: Candidate }
  | { readonly kind: "missing" }
  | Unusable
  | Failed;

type Unusable = { readonly kind: "unusable"; readonly reason: string };
type Failed = { readonly kind: "failed"; readonly reason: string };
type QqMusicAnswer = { readonly kind: "answered"; readonly body: unknown } | Unusable | Failed;

/**
 * Both calls are unofficial, because QQ Music's song pages answer boppin with an 8-byte stub and its official search
 * needs a QQ Music account.
 */
const DETAIL = "https://u.y.qq.com/cgi-bin/musicu.fcg";
const SEARCH = "https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg";
const NO_SUCH_SONG = 404;
const SHAPE_CHANGED: Unusable = { kind: "unusable", reason: "changed shape" };
/** Undocumented, so taken as a block. */
const BLOCKED = [403, 429];

export async function readQqMusicSong(fetcher: Fetcher, mid: string): Promise<SongRead> {
  // The mid becomes part of the song's link.
  if (!isQqMusicMid(mid)) return { kind: "unusable", reason: "malformed mid" };
  const data = JSON.stringify({
    songinfo: { module: "music.pf_song_detail_svr", method: "get_song_detail_yqq", param: { song_mid: mid } },
  });
  const answer = await askQqMusic(fetcher, `${DETAIL}?data=${encodeURIComponent(data)}`, "QQ Music");
  if (answer.kind !== "answered") return answer;
  const songinfo = field(answer.body, "songinfo");
  const songCode = field(songinfo, "code");
  if (songCode === NO_SUCH_SONG) return { kind: "missing" };
  if (songCode !== 0)
    return typeof songCode === "number" ? { kind: "unusable", reason: `songinfo code ${songCode}` } : SHAPE_CHANGED;
  const song = toCandidate(field(field(songinfo, "data"), "track_info"), mid);
  return song === null ? SHAPE_CHANGED : { kind: "found", song };
}

function whyNoSong(read: Exclude<SongRead, { kind: "found" }>): string {
  return read.kind === "missing" ? `songinfo code ${NO_SUCH_SONG}` : read.reason;
}

async function askQqMusic(fetcher: Fetcher, url: string, label: string): Promise<QqMusicAnswer> {
  const answer = await ask(fetcher, url, { label, read: "json", refuses: BLOCKED });
  if (answer.kind === "refused") return { kind: "unusable", reason: `blocked (${answer.status})` };
  if (answer.kind !== "answered") {
    // A 200 that isn't JSON is the answer's shape changing, not QQ Music failing to answer.
    const unreadable =
      answer.kind === "failed" && answer.status !== null && answer.status >= 200 && answer.status < 300;
    return unreadable ? SHAPE_CHANGED : { kind: "failed", reason: describe(answer.error) };
  }
  const code = field(answer.body, "code");
  if (code !== 0) return typeof code === "number" ? { kind: "unusable", reason: `code ${code}` } : SHAPE_CHANGED;
  return answer;
}

interface SearchHit {
  readonly mid: string;
  readonly title: string;
  readonly artist: string;
}

/**
 * An unusable answer finds nothing instead of throwing: otherwise a block or a changed shape would make every look fail
 * and come back ten minutes later.
 */
export async function findQqMusicLink(fetcher: Fetcher, details: TrackMeta, logTo: Log): Promise<MusicAppLink | null> {
  const key = `${details.artist} ${titleForSearch(details.title)}`.trim();
  const answer = await askQqMusic(fetcher, `${SEARCH}?key=${encodeURIComponent(key)}&format=json`, "QQ Music search");
  if (answer.kind === "failed") throw new Error(answer.reason);
  const hits = answer.kind === "answered" ? searchHits(answer.body) : answer;
  if (!Array.isArray(hits)) {
    logTo({ event: "qqmusic_unusable_answer", call: "search", reason: hits.reason });
    return null;
  }
  const hit = bestHit(details, hits);
  if (hit === null) return null;
  // The search gives no album or length, so the hit is read in detail to be judged.
  const read = await readQqMusicSong(fetcher, hit.mid);
  if (read.kind === "failed") throw new Error(read.reason);
  if (read.kind !== "found") {
    logTo({ event: "qqmusic_unusable_answer", call: "detail", mid: hit.mid, reason: whyNoSong(read) });
    return null;
  }
  return isFuzzyMatch(details, read.song)
    ? { musicApp: "qqmusic", trackId: read.song.trackId, url: read.song.url, match: "fuzzy" }
    : null;
}

/** Only one hit is read, so "Song" must not read "Song (Remastered)" when both are hits. */
function bestHit(details: TrackMeta, hits: readonly SearchHit[]): SearchHit | null {
  const plausible = hits.filter(
    (hit) => titlesMatch(details.title, hit.title) && artistsMatch(details.artist, hit.artist),
  );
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

function toCandidate(track: unknown, mid: string): Candidate | null {
  const title = text(field(track, "name"));
  const singers = field(track, "singer");
  const album = field(track, "album");
  const interval = field(track, "interval");
  if (
    title === null ||
    !Array.isArray(singers) ||
    typeof album !== "object" ||
    album === null ||
    typeof interval !== "number"
  )
    return null;
  const names = singers.map((singer) => text(field(singer, "name"))).filter((name) => name !== null);
  if (names.length === 0) return null;
  const albumMid = text(field(album, "mid"));
  return {
    trackId: mid,
    url: qqMusicLinks.canonical(mid),
    title,
    artist: names.join(", "),
    album: text(field(album, "name")),
    durationMs: interval > 0 ? interval * 1000 : null,
    artworkUrl:
      albumMid !== null && isQqMusicMid(albumMid)
        ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${albumMid}.jpg`
        : null,
    isrc: null,
  };
}

export const qqMusicFinder: QueuedFinder = {
  name: "qqmusic",
  musicApps: ["qqmusic"],
  secrets: [],
  canRun: canMatchFuzzily,
  queued: {
    // Each ask makes up to two calls, so this keeps them to about one a second.
    gapMs: 2000,
    // Another try would make more than the two calls a look may make.
    tries: 1,
    // A failed look's re-check comes 10 minutes later, when QQ Music's answer won't have changed.
    askAgainAfterMs: 20 * 60 * 60 * 1000,
  },
  async ask(details, fetcher) {
    const link = await findQqMusicLink(fetcher, details, log);
    return link === null ? [] : [link];
  },
};
