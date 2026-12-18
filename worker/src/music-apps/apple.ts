/** How boppin reaches Apple Music: the iTunes Search/Lookup API while it isn't throttling us, else Apple's public pages. */
import { ThrottledError, noSongAt } from "../lib/errors";
import { anyCase, type TrackOf } from "@boppin/paste";
import { ask, isoDurationMs, metaContent } from "../lib/http";
import { field, list, text } from "../lib/json";
import { describe, type Log } from "../lib/log";
import { ThrottleGate } from "../lib/throttle-gate";
import {
  artistsMatch,
  canMatchFuzzily,
  isFullMatch,
  isFuzzyMatch,
  pickBestMatch,
  sameLiteralTitle,
  titleForSearch,
  titlesMatch,
} from "../lib/normalize";
import type { Finder } from "../real-links";
import type { MusicAppLink } from "@boppin/bop";
import type { Candidate, Fetcher, SharedCache, TrackMeta } from "../types";
import { asLink } from "./music-app-links";

/** Storefront for lookups that don't come with one: the German catalogue. */
const DEFAULT_STOREFRONT = "de";

const ITUNES = "https://itunes.apple.com";
const WEB = "https://music.apple.com";
const SONG_HEAD_LIMIT_BYTES = 96 * 1024;
const SEARCH_PAGE_LIMIT_BYTES = 2 * 1024 * 1024;
const MAX_PAGE_CHECKS = 3;

/** One per isolate (see ThrottleGate): a broken cache never fails a look. */
export function itunesGate(sharedCache: () => SharedCache | null): ItunesGate {
  return { [GATE]: new ThrottleGate(GATE_KEY, sharedCache) };
}

const GATE = Symbol("ItunesGate");

/** Opaque: only `appleAccess` reads or closes it. */
export interface ItunesGate {
  readonly [GATE]: Readonly<ThrottleGate>;
}

export interface AppleAccessDeps {
  readonly gate: ItunesGate;
  /** Production passes `applePagesOverBinding`, so each page read is an invocation of its own; omitted, pages are read in-process. */
  readonly pages?: ApplePages | undefined;
  readonly now: () => number;
  readonly log: Log;
}

/** Built per invocation: pages over the STEPS binding need `this.env`, which exists only inside one. */
export function appleAccess(deps: AppleAccessDeps): AppleAccess {
  const gate = deps.gate[GATE];

  async function viaItunes<T>(call: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> {
    if (!(await gate.isOpen(deps.now()))) return { ok: false };
    try {
      return { ok: true, value: await call() };
    } catch (error) {
      if (error instanceof ThrottledError) {
        deps.log({ event: "itunes_throttled", retryAfterSeconds: error.retryAfterSeconds });
        // Read again: each refusal starts a fresh back-off from when it came.
        await gate.close(deps.now(), BACKOFF_SECONDS);
      } else {
        deps.log({ event: "itunes_failed", error: describe(error) });
      }
      return { ok: false };
    }
  }

  return {
    forLook(fetcher, count) {
      const elsewhere = deps.pages;
      // Pages read elsewhere bypass the look's fetcher, so each is counted here, before it starts:
      // a read that fails was still a request.
      const pages: ApplePages =
        elsewhere === undefined
          ? applePagesInProcess(fetcher)
          : {
              search: (term, storefront) => (count(), elsewhere.search(term, storefront)),
              song: (id, storefront) => (count(), elsewhere.song(id, storefront)),
            };
      return {
        async source({ id, storefront }) {
          const country = storefront ?? DEFAULT_STOREFRONT;
          const looked = await viaItunes(() => itunesLookup(fetcher, id, country));
          // Lookup may answer with no result or another track's: not a failure, so the song page answers without a log.
          let song = looked.ok ? looked.value.find((candidate) => candidate.trackId === id) : undefined;
          if (song === undefined) {
            const page = await pages.song(id, country);
            if (page === null) throw noSongAt("apple");
            song = page;
          }
          // The pasted link itself is the fallback: its ID was validated by the parser.
          const link = asLink("apple", song, "source") ?? {
            musicApp: "apple",
            trackId: id,
            url: `${WEB}/${country}/song/${id}`,
            match: "source",
          };
          return { meta: song, link };
        },

        async findRealLink(details) {
          const searched = await viaItunes(() => itunesSearch(fetcher, searchTerm(details), DEFAULT_STOREFRONT));
          const match = searched.ok
            ? pickBestMatch(details, searched.value)
            : await matchViaPages(pages, details, DEFAULT_STOREFRONT);
          return match === null ? null : asLink("apple", match, "fuzzy");
        },
      };
    },
  };
}

export interface AppleAccess {
  /** `count` is called once per page read elsewhere, which `fetcher` never sees. */
  readonly forLook: (fetcher: Fetcher, count: () => void) => AppleLook;
}

/** A failed page read rejects the whole call: no next hit, no retry, no gate change. */
export interface AppleLook {
  readonly source: (track: TrackOf<"apple">) => Promise<{ readonly meta: TrackMeta; readonly link: MusicAppLink }>;
  readonly findRealLink: (details: TrackMeta) => Promise<MusicAppLink | null>;
}

export interface ApplePages {
  readonly search: (term: string, storefront: string) => Promise<Candidate[]>;
  /** Null rather than an error when there is no song: error subclasses don't survive RPC. */
  readonly song: (id: string, storefront: string) => Promise<Candidate | null>;
}

export function applePagesInProcess(fetcher: Fetcher): ApplePages {
  return {
    search: (term, storefront) => fetchSearchPage(fetcher, term, storefront),
    song: (id, storefront) => fetchSongPage(fetcher, id, storefront),
  };
}

/**
 * Page reads in an invocation of their own, so they aren't charged to the lookup's CPU budget. Not
 * steps: a paste never calls them. They must read in-process, never over the binding again, which would loop.
 */
export interface ApplePageCalls {
  readonly appleSearchPage: (term: string, storefront: string) => Promise<Candidate[]>;
  readonly appleSongPage: (id: string, storefront: string) => Promise<Candidate | null>;
}

export function applePagesOverBinding(binding: ApplePageCalls): ApplePages {
  return {
    search: (term, storefront) => binding.appleSearchPage(term, storefront),
    song: (id, storefront) => binding.appleSongPage(id, storefront),
  };
}

/**
 * How long one refusal keeps us away from the iTunes API. Deliberately longer than its Retry-After
 * (about a minute): from Cloudflare the API refused 227 of 227 probe requests, so trying again
 * every minute mostly buys another wasted call.
 */
const BACKOFF_SECONDS = 600;
const GATE_KEY = "https://gate.boppin.invalid/itunes";

const ARTWORK_SIZE = anyCase(/\/[^/]*\.(?:jpe?g|png|webp)$/u);

/** Any Apple artwork URL ends in a size segment (`100x100bb.jpg`, `1200x630wp-60.jpg`) that sets the size served. */
export function artwork600(url: unknown): string | null {
  if (typeof url !== "string" || url.length === 0) return null;
  return url.replace(ARTWORK_SIZE, "/600x600bb.jpg");
}

function fromItunes(song: unknown): Candidate | null {
  const id = field(song, "trackId");
  const title = text(field(song, "trackName"));
  const viewUrl = text(field(song, "trackViewUrl"));
  if (field(song, "kind") !== "song" || typeof id !== "number" || title === null || viewUrl === null) return null;
  const url = new URL(viewUrl);
  url.searchParams.delete("uo");
  const length = field(song, "trackTimeMillis");
  return {
    trackId: String(id),
    url: url.toString(),
    title,
    artist: text(field(song, "artistName")) ?? "",
    album: text(field(song, "collectionName")),
    durationMs: typeof length === "number" ? length : null,
    artworkUrl: artwork600(field(song, "artworkUrl100")),
    isrc: null,
  };
}

/** iTunes throttles with a 403 as well as a 429. */
async function itunes(fetcher: Fetcher, path: string): Promise<Candidate[]> {
  const answer = await ask(fetcher, `${ITUNES}${path}`, { label: "iTunes", read: "json", refuses: [403, 429] });
  if (answer.kind === "refused") throw new ThrottledError("iTunes", answer.status, answer.retryAfterSeconds);
  if (answer.kind !== "answered") throw answer.error;
  return list(field(answer.body, "results"))
    .map((song) => fromItunes(song))
    .filter((candidate) => candidate !== null);
}

function itunesLookup(fetcher: Fetcher, id: string, storefront: string): Promise<Candidate[]> {
  return itunes(fetcher, `/lookup?id=${encodeURIComponent(id)}&country=${storefront}&entity=song`);
}

function itunesSearch(fetcher: Fetcher, term: string, storefront: string): Promise<Candidate[]> {
  return itunes(fetcher, `/search?term=${encodeURIComponent(term)}&entity=song&country=${storefront}&limit=15`);
}

const JSON_LD = anyCase(/<script[^>]*type="?application\/ld\+json"?[^>]*>([\s\S]*?)<\/script>/u);

export function parseSongPage(html: string, id: string, storefront: string): Candidate | null {
  const block = JSON_LD.exec(html)?.[1];
  if (block === undefined) return null;
  let data: unknown;
  try {
    data = JSON.parse(block);
  } catch {
    return null;
  }
  const title = text(field(data, "name"));
  if (title === null) return null;
  return {
    trackId: id,
    url: metaContent(html, "og:url") ?? text(field(data, "url")) ?? `${WEB}/${storefront}/song/${id}`,
    title,
    artist: artistNames(field(data, "audio", "byArtist"), "name"),
    album: text(field(data, "audio", "inAlbum", "name")),
    durationMs: isoDurationMs(
      field(data, "audio", "duration") ?? field(data, "timeRequired") ?? metaContent(html, "music:song:duration"),
    ),
    artworkUrl: artwork600(field(data, "image") ?? metaContent(html, "og:image")),
    isrc: null,
  };
}

function artistNames(artists: unknown, nameKey: string): string {
  return list(artists)
    .map((artist) => text(field(artist, nameKey)))
    .filter((name) => name !== null)
    .join(", ");
}

/** Only the `<head>` is read: the song's JSON-LD block is there. */
export async function fetchSongPage(fetcher: Fetcher, id: string, storefront: string): Promise<Candidate | null> {
  const answer = await ask(fetcher, `${WEB}/${storefront}/song/${encodeURIComponent(id)}`, {
    label: "music.apple.com",
    read: { until: "</head>", maxBytes: SONG_HEAD_LIMIT_BYTES },
  });
  if (answer.kind === "missing") return null;
  if (answer.kind !== "answered") throw answer.error;
  return parseSongPage(answer.body, id, storefront);
}

const OTHER_SECTION = /\{"id":"(?!track-section)[a-z-]+-section - [a-z_]+"/gu;

/**
 * The whole blob is about 400 kB of JSON, the song section a quarter of that, so the section is cut
 * out and parsed on its own; if the cut isn't valid JSON (the page changed shape), the whole blob is parsed.
 */
function songSection(html: string, start: number, end: number): unknown {
  const sectionStart = html.indexOf('{"id":"track-section', start);
  if (sectionStart !== -1 && sectionStart < end) {
    OTHER_SECTION.lastIndex = sectionStart + 1;
    const next = OTHER_SECTION.exec(html);
    if (next !== null && next.index < end) {
      try {
        // The sections are siblings in an array: this one ends at the comma before the next.
        return JSON.parse(html.slice(sectionStart, next.index - 1));
      } catch {
        // Fall through to the whole blob.
      }
    }
  }
  try {
    const sections = list(field(JSON.parse(html.slice(start, end)), "data", "0", "data", "sections"));
    return sections.find((section) => text(field(section, "id"))?.startsWith("track-section") === true);
  } catch {
    return undefined;
  }
}

export function parseSearchPage(html: string): Candidate[] {
  const marker = 'id="serialized-server-data">';
  const markerAt = html.indexOf(marker);
  if (markerAt === -1) return [];
  const start = markerAt + marker.length;
  const end = html.indexOf("</script>", start);
  if (end === -1) return [];
  const songs = songSection(html, start, end);
  const candidates: Candidate[] = [];
  for (const item of list(field(songs, "items"))) {
    const descriptor = field(item, "contentDescriptor");
    const id = text(field(descriptor, "identifiers", "storeAdamID"));
    const url = text(field(descriptor, "url"));
    const title = text(field(item, "title"));
    if (field(descriptor, "kind") !== "song" || id === null || url === null || title === null) continue;
    candidates.push({
      trackId: id,
      url,
      title,
      artist: artistNames(field(item, "subtitleLinks"), "title"),
      album: null,
      durationMs: null,
      artworkUrl: null,
      isrc: null,
    });
  }
  return candidates;
}

export async function fetchSearchPage(fetcher: Fetcher, term: string, storefront: string): Promise<Candidate[]> {
  const answer = await ask(fetcher, `${WEB}/${storefront}/search?term=${encodeURIComponent(term)}`, {
    label: "music.apple.com search",
    read: { maxBytes: SEARCH_PAGE_LIMIT_BYTES },
  });
  if (answer.kind !== "answered") throw answer.error;
  return answer.body === null ? [] : parseSearchPage(answer.body);
}

/** Search rows carry no album or length, so those come from each hit's own song page, read as few as the ranking allows. */
async function matchViaPages(pages: ApplePages, source: TrackMeta, storefront: string): Promise<Candidate | null> {
  const hits = await pages.search(searchTerm(source), storefront);
  const plausible = hits.filter(
    (hit) => titlesMatch(source.title, hit.title) && artistsMatch(source.artist, hit.artist),
  );
  // Hits carry their titles, so the same literal title goes first at no cost; search order holds within each group.
  const literal = plausible.filter((hit) => sameLiteralTitle(source.title, hit.title));
  const ordered = [...literal, ...plausible.filter((hit) => !literal.includes(hit))].slice(0, MAX_PAGE_CHECKS);
  // One page at a time, stopping at a fit nothing could beat but by length; otherwise rank every fit read.
  const fits: Candidate[] = [];
  for (const hit of ordered) {
    const song = await pages.song(hit.trackId, storefront);
    if (song === null || !isFuzzyMatch(source, song)) continue;
    const fit = { ...song, url: hit.url };
    if (isFullMatch(source, fit)) return fit;
    fits.push(fit);
  }
  return pickBestMatch(source, fits);
}

function searchTerm(source: TrackMeta): string {
  return `${source.artist} ${titleForSearch(source.title)}`.trim();
}

export const appleFinder: Finder = {
  name: "apple",
  musicApps: ["apple"],
  secrets: [],
  canRun: canMatchFuzzily,
  async find(details, { apple }) {
    const link = await apple.findRealLink(details);
    return link === null ? { links: [], details: {} } : { links: [link], details: {} };
  },
};
