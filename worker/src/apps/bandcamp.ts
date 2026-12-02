/**
 * How boppin reaches Bandcamp: its public track page and its search box's endpoint, with no API
 * and no account. The search endpoint is unofficial, OK'd by the owner for Bandcamp (#87), since
 * Bandcamp has no lookup by ISRC and MusicBrainz holds no Bandcamp links.
 */
import { PasteError, musicServiceNotAnswering } from "../lib/errors";
import { ask, isoDurationMs } from "../lib/http";
import { field } from "../lib/json";
import { log } from "../lib/log";
import { artistsMatch, canMatchFuzzily, isFuzzyMatch, normalizeArtist, sameLiteralTitle, titleForSearch, titlesMatch } from "../lib/normalize";
import { asIsrc } from "../lib/isrc";
import { linkIn } from "../lib/link-url";
import type { QueuedFinder } from "../real-links";
import type { SourceAppLinks, TrackOf } from "../source-apps";
import type { AppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "../types";

/** `<artist>.bandcamp.com`: the one form a link to Bandcamp can be told by. */
const ARTIST_HOST = /^([a-z0-9-]+)\.bandcamp\.com$/;
const SLUG = /^[a-z0-9_-]+$/i;

export const bandcampLinks: SourceAppLinks = {
  read({ host, segments }) {
    if (host !== "bandcamp.com" && !host.endsWith(".bandcamp.com")) return null;
    const artist = ARTIST_HOST.exec(host)?.[1];
    const [type, slug, ...rest] = segments;
    if (artist !== undefined && type === "track" && slug !== undefined && SLUG.test(slug) && rest.length === 0) {
      // Bandcamp makes its slugs in lower case, so a slug typed in another case is the same pasted link.
      return { kind: "track", id: `${artist}/${slug.toLowerCase()}` };
    }
    return artist !== undefined && type === "album" ? { kind: "other-page" } : { kind: "no-song" };
  },
  /** `id` is `<artist>/<slug>`. */
  canonical(id) {
    const [artist, slug] = id.split("/");
    return `https://${artist}.bandcamp.com/track/${slug}`;
  },
};

export function bandcampLook(fetcher: Fetcher): BandcampLook {
  return {
    async source(track) {
      const url = bandcampLinks.canonical(track.id);
      const read = await readTrackPage(fetcher, url);
      if (read.kind === "missing") throw new PasteError("not_found", "Bandcamp doesn't have a song at that link.");
      if (read.kind !== "found") throw musicServiceNotAnswering();
      // The parser built the link from a checked artist and slug, so it is the source link as it is.
      const link: AppLink = { provider: "bandcamp", providerId: track.id, url, match: "source" };
      return { meta: read.track, link };
    },
  };
}

export interface BandcampLook {
  source(track: TrackOf<"bandcamp">): Promise<{ meta: TrackMeta; link: AppLink }>;
}

/**
 * `unusable`: Bandcamp answered, but not with something boppin can read (its client challenge, a
 * changed shape, a block). `failed`: no answer came (a timeout, a network error, an HTTP error).
 */
type TrackRead = { kind: "found"; track: TrackMeta } | { kind: "missing" } | Unusable | Failed;
type Unusable = { kind: "unusable"; reason: string };
type Failed = { kind: "failed"; error: Error };

/**
 * The page's first JSON-LD block ends 32 to 36 kB in; its `data-tralbum` ends up to 92 kB in and
 * took up to 14 ms of CPU to read (#107), so the read stops at the block's end.
 */
const JSON_LD = '<script type="application/ld+json">';
const READ_LIMIT_BYTES = 64 * 1024;
const SEARCH = "https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic";
const SEARCH_LIMIT_BYTES = 256 * 1024;
/** Neither is documented: the search endpoint is unofficial, so these are taken as a block. */
const BLOCKED = [403, 429];

/** Some addresses get this page in place of any other, with a 200. */
const isChallenge = (body: string): boolean => body.includes("<title>Client Challenge</title>");

async function readTrackPage(fetcher: Fetcher, url: string): Promise<TrackRead> {
  const page = await ask(fetcher, url, { label: "Bandcamp", read: { until: "</script>", after: JSON_LD, maxBytes: READ_LIMIT_BYTES }, refuses: BLOCKED });
  if (page.kind === "missing") return { kind: "missing" };
  if (page.kind === "refused") return { kind: "unusable", reason: `blocked (${page.status})` };
  if (page.kind !== "answered") return { kind: "failed", error: page.error };
  const track = parseTrackPage(page.body);
  if (track !== null) return { kind: "found", track };
  return { kind: "unusable", reason: isChallenge(page.body) ? "challenge" : "no recording" };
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
    durationMs: typeof duration === "string" ? isoDurationMs(duration.replace(/^P(?!T)/, "PT")) : null,
    artworkUrl: image?.startsWith("https://") === true ? image : null,
    isrc: isrc === null ? null : asIsrc(isrc),
  };
}

interface SearchHit {
  title: string;
  artist: string;
  track: TrackOf<"bandcamp">;
}

/**
 * A hit gives no length, so the best hit on title and artist is read from its track page and judged
 * on the usual rule: two calls at most. An unusable answer finds nothing, so a challenge or a
 * changed shape doesn't make every look fail and come back ten minutes later.
 *
 * Throws when a call gets no answer.
 */
export async function findBandcampLink(fetcher: Fetcher, details: TrackMeta, log: (entry: Record<string, unknown>) => void): Promise<AppLink | null> {
  const hits = await search(fetcher, `${details.artist} ${titleForSearch(details.title)}`.trim());
  if (!Array.isArray(hits)) {
    log({ event: "bandcamp_unusable_answer", call: "search", reason: hits.reason });
    return null;
  }
  const hit = bestHit(details, hits);
  if (hit === null) return null;
  const read = await readTrackPage(fetcher, hit.track.canonical);
  if (read.kind === "failed") throw read.error;
  if (read.kind !== "found") {
    log({ event: "bandcamp_unusable_answer", call: "page", url: hit.track.canonical, reason: read.kind === "missing" ? "missing" : read.reason });
    return null;
  }
  return isFuzzyMatch(details, read.track) ? { provider: "bandcamp", providerId: hit.track.id, url: hit.track.canonical, match: "fuzzy" } : null;
}

/** Throws when the search gets no answer. */
async function search(fetcher: Fetcher, searchText: string): Promise<SearchHit[] | Unusable> {
  const answer = await ask(fetcher, SEARCH, {
    label: "Bandcamp search",
    read: { maxBytes: SEARCH_LIMIT_BYTES },
    json: { search_text: searchText, search_filter: "t", full_page: false, fan_id: null },
    refuses: BLOCKED,
  });
  if (answer.kind === "refused") return { kind: "unusable", reason: `blocked (${answer.status})` };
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
    // One odd hit mustn't hide a good one further down; only a list with none complete has changed.
    if (title === null || artist === null || url === null) continue;
    complete += 1;
    const track = bandcampTrack(url);
    // A label's or an artist's own domain: its link isn't on a host the Catalog takes.
    if (track !== null) hits.push({ title, artist, track });
  }
  return results.length > 0 && complete === 0 ? SHAPE_CHANGED : hits;
}

function bandcampTrack(url: string): TrackOf<"bandcamp"> | null {
  const link = linkIn(url);
  const read = link === null ? null : bandcampLinks.read(link);
  return read?.kind === "track" ? { kind: "track", provider: "bandcamp", id: read.id, storefront: null, canonical: bandcampLinks.canonical(read.id) } : null;
}

/**
 * Covers and edits titled "<artist> - <title>" come first, so the right track is rarely the first
 * hit. The same title by the same artist was the official track for 9 of 10 songs (#107); of two
 * such hits (an edition and its deluxe copy, or a later upload under the artist's name) the
 * search lists the official one first.
 */
function bestHit(details: TrackMeta, hits: readonly SearchHit[]): SearchHit | null {
  const plausible = hits.filter((hit) => titlesMatch(details.title, hit.title) && artistsMatch(details.artist, hit.artist));
  const sameTitle = plausible.filter((hit) => sameLiteralTitle(details.title, hit.title));
  return sameTitle.find((hit) => normalizeArtist(hit.artist) === normalizeArtist(details.artist)) ?? sameTitle[0] ?? plausible[0] ?? null;
}

/**
 * Bandcamp's search box endpoint is unofficial (see this module's head). Its line's gap
 * keeps the two calls of each ask to about one a second.
 */
export const bandcampFinder: QueuedFinder = {
  name: "bandcamp",
  apps: ["bandcamp"],
  secrets: [],
  canRun: canMatchFuzzily,
  queued: {
    gapMs: 2000,
    // As for QQ Music: one try keeps a look to two calls.
    tries: 1,
    askAgainAfterMs: 20 * 60 * 60 * 1000,
  },
  async ask(details, fetcher) {
    const link = await findBandcampLink(fetcher, details, log);
    return link === null ? [] : [link];
  },
};
