import { asIsrc, linkIn, type TrackOf, bandcampLinks } from "@boppin/paste";
import { musicAppNotAnswering, noSongAt } from "../http/errors";
import { ask, isoDurationMs } from "../http/http";
import { field } from "../lib/json";
import { log, type Log } from "../lib/log";
import {
  artistsMatch,
  canMatchFuzzily,
  isFuzzyMatch,
  normalizeArtist,
  sameLiteralTitle,
  titleForSearch,
  titlesMatch,
} from "../matching/normalize";
import type { QueuedFinder } from "./finder-types";
import type { MusicAppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "../lib/types";

export function bandcampLook(fetcher: Fetcher): BandcampLook {
  return {
    async source(track) {
      const url = bandcampLinks.canonical(track.id);
      const read = await readTrackPage(fetcher, url);
      if (read.kind === "missing") throw noSongAt("bandcamp");
      if (read.kind !== "found") throw musicAppNotAnswering();
      const link: MusicAppLink = { musicApp: "bandcamp", trackId: track.id, url, match: "source" };
      return { meta: read.track, link };
    },
  };
}

export interface BandcampLook {
  readonly source: (track: TrackOf<"bandcamp">) => Promise<{ readonly meta: TrackMeta; readonly link: MusicAppLink }>;
}

type TrackRead =
  | { readonly kind: "found"; readonly track: TrackMeta }
  | { readonly kind: "missing" }
  | Unusable
  | Failed;
type Unusable = { readonly kind: "unusable"; readonly reason: string };
type Failed = { readonly kind: "failed"; readonly error: Error };

/** The read stops at this block's end: `data-tralbum` ends up to 92 kB in and took up to 14 ms of CPU to read. */
const JSON_LD = '<script type="application/ld+json">';
/** The JSON-LD block ends 32 to 36 kB in. */
const READ_LIMIT_BYTES = 64 * 1024;
/** Unofficial, but Bandcamp has no lookup by ISRC. */
const SEARCH = "https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic";
const SEARCH_LIMIT_BYTES = 256 * 1024;
/** Bandcamp documents neither, so both are taken as a block. */
const BLOCKED = [403, 429];
/** Bandcamp Pro custom domains redirect off bandcamp.com; only artist subdomains are followed. */
const BANDCAMP_ARTIST_HOST = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.bandcamp\.com$/u;
const MAX_HOPS = 3;
const REDIRECTED: Unusable = { kind: "unusable", reason: "redirected" };

/** Some addresses get this page in place of any other, with a 200. */
const isChallenge = (body: string): boolean => body.includes("<title>Client Challenge</title>");

const isRedirectStatus = (status: number | null): boolean => status !== null && status >= 300 && status < 400;

function bandcampRedirectTarget(location: string, base: string): string | null {
  if (location.trim() === "" || !URL.canParse(location, base)) return null;
  const next = new URL(location, base);
  if (
    next.protocol !== "https:" ||
    next.username !== "" ||
    next.password !== "" ||
    next.port !== "" ||
    !BANDCAMP_ARTIST_HOST.test(next.hostname)
  ) {
    return null;
  }
  return next.toString();
}

async function readTrackPage(fetcher: Fetcher, url: string): Promise<TrackRead> {
  let current = url;
  for (let hop = 0; hop < MAX_HOPS; hop++) {
    const page = await ask(fetcher, current, {
      label: "Bandcamp",
      read: { until: "</script>", after: JSON_LD, maxBytes: READ_LIMIT_BYTES },
      refuses: BLOCKED,
      redirect: "manual",
    });
    if (page.kind === "redirected") {
      const next = bandcampRedirectTarget(page.location, current);
      if (next === null) return REDIRECTED;
      current = next;
      continue;
    }
    if (page.kind === "missing") return { kind: "missing" };
    if (page.kind === "refused") return { kind: "unusable", reason: `blocked (${page.status})` };
    if (page.kind === "failed" && isRedirectStatus(page.status)) return REDIRECTED;
    if (page.kind !== "answered") return { kind: "failed", error: page.error };
    const track = parseTrackPage(page.body);
    if (track !== null) return { kind: "found", track };
    return { kind: "unusable", reason: isChallenge(page.body) ? "challenge" : "no recording" };
  }
  return REDIRECTED;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function isRecording(type: unknown): boolean {
  return type === "MusicRecording" || (Array.isArray(type) && type.includes("MusicRecording"));
}

function parseTrackPage(html: string): TrackMeta | null {
  const start = html.indexOf(JSON_LD);
  if (start === -1) return null;
  const end = html.indexOf("</script>", start);
  if (end === -1) return null;
  let data: unknown;
  try {
    data = JSON.parse(html.slice(start + JSON_LD.length, end));
  } catch {
    return null;
  }
  const title = text(field(data, "name"));
  if (!isRecording(field(data, "@type")) || title === null) return null;

  const duration = field(data, "duration");
  const image = text(field(data, "image"));
  const isrc = text(field(data, "isrcCode"));
  return {
    title,
    artist: text(field(field(data, "byArtist"), "name")) ?? "",
    album: text(field(field(data, "inAlbum"), "name")),
    // Bandcamp writes `P00H03M15S`, without the T an ISO 8601 time needs.
    durationMs: typeof duration === "string" ? isoDurationMs(duration.replace(/^P(?!T)/u, "PT")) : null,
    artworkUrl: image?.startsWith("https://") === true ? image : null,
    isrc: isrc === null ? null : asIsrc(isrc),
  };
}

interface SearchHit {
  readonly title: string;
  readonly artist: string;
  readonly track: TrackOf<"bandcamp">;
}

/**
 * An unusable answer finds nothing instead of throwing, or a challenge or a changed shape would make every look fail
 * and come back ten minutes later.
 */
export async function findBandcampLink(fetcher: Fetcher, details: TrackMeta, logTo: Log): Promise<MusicAppLink | null> {
  const hits = await search(fetcher, `${details.artist} ${titleForSearch(details.title)}`.trim());
  if (!Array.isArray(hits)) {
    logTo({ event: "bandcamp_unusable_answer", call: "search", reason: hits.reason });
    return null;
  }
  const hit = bestHit(details, hits);
  if (hit === null) return null;
  // A hit gives no length, so the match is judged on its track page.
  const read = await readTrackPage(fetcher, hit.track.canonical);
  if (read.kind === "failed") throw read.error;
  if (read.kind !== "found") {
    logTo({
      event: "bandcamp_unusable_answer",
      call: "page",
      url: hit.track.canonical,
      reason: read.kind === "missing" ? "missing" : read.reason,
    });
    return null;
  }
  return isFuzzyMatch(details, read.track)
    ? { musicApp: "bandcamp", trackId: hit.track.id, url: hit.track.canonical, match: "fuzzy" }
    : null;
}

async function search(fetcher: Fetcher, searchText: string): Promise<SearchHit[] | Unusable> {
  const answer = await ask(fetcher, SEARCH, {
    label: "Bandcamp search",
    read: { maxBytes: SEARCH_LIMIT_BYTES },
    json: { search_text: searchText, search_filter: "t", full_page: false, fan_id: null },
    refuses: BLOCKED,
    redirect: "manual",
  });
  if (answer.kind === "refused") return { kind: "unusable", reason: `blocked (${answer.status})` };
  if (answer.kind === "redirected" || (answer.kind === "failed" && isRedirectStatus(answer.status))) {
    return REDIRECTED;
  }
  if (answer.kind !== "answered") throw answer.error;
  if (answer.body === null) return { kind: "unusable", reason: "too long" };
  let body: unknown;
  try {
    body = JSON.parse(answer.body);
  } catch {
    return { kind: "unusable", reason: isChallenge(answer.body) ? "challenge" : "changed shape" };
  }
  return searchHits(body);
}

const SHAPE_CHANGED: Unusable = { kind: "unusable", reason: "changed shape" };

function searchHits(body: unknown): SearchHit[] | Unusable {
  const results = field(field(body, "auto"), "results");
  if (!Array.isArray(results)) return SHAPE_CHANGED;
  const hits: SearchHit[] = [];
  let complete = 0;
  for (const result of results) {
    const title = text(field(result, "name"));
    const artist = text(field(result, "band_name"));
    const url = text(field(result, "item_url_path"));
    // One odd hit mustn't hide a good one further down, so only a list with none complete counts as changed.
    if (title === null || artist === null || url === null) continue;
    complete += 1;
    const track = bandcampTrack(url);
    // Null for a label's or an artist's own domain, which the Catalog doesn't take.
    if (track !== null) hits.push({ title, artist, track });
  }
  return results.length > 0 && complete === 0 ? SHAPE_CHANGED : hits;
}

function bandcampTrack(url: string): TrackOf<"bandcamp"> | null {
  const link = linkIn(url);
  const read = link === null ? null : bandcampLinks.read(link);
  return read?.kind === "track"
    ? {
        kind: "track",
        musicApp: "bandcamp",
        id: read.id,
        storefront: null,
        canonical: bandcampLinks.canonical(read.id),
      }
    : null;
}

/**
 * Bandcamp lists covers and edits titled "<artist> - <title>" first, but the first hit with the same title by the same
 * artist was the official track for 9 of 10 songs.
 */
function bestHit(details: TrackMeta, hits: readonly SearchHit[]): SearchHit | null {
  const plausible = hits.filter(
    (hit) => titlesMatch(details.title, hit.title) && artistsMatch(details.artist, hit.artist),
  );
  const sameTitle = plausible.filter((hit) => sameLiteralTitle(details.title, hit.title));
  return (
    sameTitle.find((hit) => normalizeArtist(hit.artist) === normalizeArtist(details.artist)) ??
    sameTitle[0] ??
    plausible[0] ??
    null
  );
}

export const bandcampFinder: QueuedFinder = {
  name: "bandcamp",
  musicApps: ["bandcamp"],
  secrets: [],
  canRun: canMatchFuzzily,
  queued: {
    // An ask makes two calls, so this keeps them to about one a second.
    gapMs: 2000,
    // One try keeps a look to two calls.
    tries: 1,
    askAgainAfterMs: 20 * 60 * 60 * 1000,
  },
  async ask(details, fetcher) {
    const link = await findBandcampLink(fetcher, details, log);
    return link === null ? [] : [link];
  },
};
