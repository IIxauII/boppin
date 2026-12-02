/** How boppin reaches Apple Music: the iTunes Search/Lookup API while it isn't throttling us, else Apple's public pages. */
import { PasteError, ThrottledError } from "../lib/errors";
import { ask, isoDurationMs, metaContent } from "../lib/http";
import { describe } from "../lib/log";
import { ThrottleGate } from "../lib/throttle-gate";
import { artistsMatch, canMatchFuzzily, isFullMatch, isFuzzyMatch, pickBestMatch, sameLiteralTitle, titleForSearch, titlesMatch } from "../lib/normalize";
import type { Finder } from "../real-links";
import type { SourceAppLinks, TrackOf } from "../source-apps";
import type { AppLink } from "@boppin/bop";
import type { Candidate, Fetcher, TrackMeta } from "../types";
import { asLink } from "./app-links";

const HOSTS = new Set(["music.apple.com", "geo.music.apple.com", "embed.music.apple.com", "itunes.apple.com"]);
const SHORT_HOSTS = new Set(["apple.co", "www.apple.co"]);
const OTHER_PAGES = new Set(["playlist", "artist", "station", "music-video"]);

export const appleLinks: SourceAppLinks = {
  read({ host, segments, url }) {
    // www.apple.co answers as apple.co does, so both are one pasted link.
    if (SHORT_HOSTS.has(host)) return segments.length >= 1 ? { kind: "short", url: `https://apple.co/${segments.join("/")}` } : { kind: "no-path" };
    if (!HOSTS.has(host)) return null;
    const hasStorefront = segments[0] !== undefined && /^[a-z]{2}$/i.test(segments[0]);
    const storefront = hasStorefront ? (segments[0] as string).toLowerCase() : null;
    const rest = hasStorefront ? segments.slice(1) : segments;
    const type = rest[0];
    const last = rest[rest.length - 1];
    if (type === "album") {
      // Apple's own apple.co redirects can start their tracking with a second "?": "?i=123?app=music".
      const track = /^\d+(?=\?|$)/.exec(url.searchParams.get("i") ?? "")?.[0];
      return track !== undefined ? { kind: "track", id: track, storefront } : { kind: "other-page" };
    }
    if (type === "song" && last !== undefined && rest.length >= 2) {
      const id = /^(?:id)?(\d+)$/.exec(last)?.[1];
      if (id !== undefined) return { kind: "track", id, storefront };
    }
    return type !== undefined && OTHER_PAGES.has(type) ? { kind: "other-page" } : { kind: "no-song" };
  },
  canonical: (id) => `https://music.apple.com/song/${id}`,
  // apple.co has no host to hop to and no page to read: its one redirect has to land on the song itself.
  shortLinks: {},
};

/** Storefront for lookups that don't come with one: the German catalogue. */
const DEFAULT_STOREFRONT = "de";

const ITUNES = "https://itunes.apple.com";
const WEB = "https://music.apple.com";
const SONG_HEAD_LIMIT_BYTES = 96 * 1024;
const SEARCH_PAGE_LIMIT_BYTES = 2 * 1024 * 1024;
const MAX_PAGE_CHECKS = 3;

/** One per isolate (see ThrottleGate): a broken cache never fails a look. */
export function itunesGate(sharedCache: () => Cache | null): ItunesGate {
  return new Gate(sharedCache);
}

const GATE_BRAND = Symbol("ItunesGate");

/** Opaque: only `appleAccess` reads or closes it. */
export interface ItunesGate {
  readonly [GATE_BRAND]: true;
}

export interface AppleAccessDeps {
  gate: ItunesGate;
  /** Production passes `applePagesOverBinding`, so each page read is an invocation of its own; omitted, pages are read in-process. */
  pages?: ApplePages;
  now(): number;
  log(entry: Record<string, unknown>): void;
}

/** Built per invocation: pages over the STEPS binding need `this.env`, which exists only inside one. */
export function appleAccess(deps: AppleAccessDeps): AppleAccess {
  const gate = deps.gate as Gate;

  async function viaItunes<T>(call: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> {
    if (!(await gate.isOpen(deps.now()))) return { ok: false };
    try {
      return { ok: true, value: await call() };
    } catch (error) {
      if (error instanceof ThrottledError) {
        deps.log({ event: "itunes_throttled", retryAfterSeconds: error.retryAfterSeconds });
        // Read again: each refusal starts a fresh back-off from when it came.
        await gate.close(deps.now());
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
          let song = looked.ok ? looked.value.find((candidate) => candidate.providerId === id) : undefined;
          if (song === undefined) {
            const page = await pages.song(id, country);
            if (page === null) throw new PasteError("not_found", "Apple Music doesn't have a song at that link.");
            song = page;
          }
          // The pasted link itself is the fallback: its ID was validated by the parser.
          const link = asLink("apple", song, "source") ?? { provider: "apple", providerId: id, url: `${WEB}/${country}/song/${id}`, match: "source" };
          return { meta: song as TrackMeta, link };
        },

        async findRealLink(details) {
          const searched = await viaItunes(() => itunesSearch(fetcher, searchTerm(details), DEFAULT_STOREFRONT));
          const match = searched.ok ? pickBestMatch(details, searched.value) : await matchViaPages(pages, details, DEFAULT_STOREFRONT);
          return match === null ? null : asLink("apple", match, "fuzzy");
        },
      };
    },
  };
}

export interface AppleAccess {
  /** `count` is called once per page read elsewhere, which `fetcher` never sees. */
  forLook(fetcher: Fetcher, count: () => void): AppleLook;
}

/** A failed page read rejects the whole call: no next hit, no retry, no gate change. */
export interface AppleLook {
  source(track: TrackOf<"apple">): Promise<{ meta: TrackMeta; link: AppLink }>;
  findRealLink(details: TrackMeta): Promise<AppLink | null>;
}

export interface ApplePages {
  search(term: string, storefront: string): Promise<Candidate[]>;
  /** Null rather than an error when there is no song: error subclasses don't survive RPC. */
  song(id: string, storefront: string): Promise<Candidate | null>;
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
  appleSearchPage(term: string, storefront: string): Promise<Candidate[]>;
  appleSongPage(id: string, storefront: string): Promise<Candidate | null>;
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

class Gate implements ItunesGate {
  readonly [GATE_BRAND] = true as const;
  private readonly gate: ThrottleGate;

  constructor(sharedCache: () => Cache | null) {
    this.gate = new ThrottleGate(GATE_KEY, sharedCache);
  }

  isOpen(now: number): Promise<boolean> {
    return this.gate.isOpen(now);
  }

  close(now: number): Promise<void> {
    return this.gate.close(now, BACKOFF_SECONDS);
  }
}

interface ItunesSong {
  wrapperType?: string;
  kind?: string;
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  trackTimeMillis?: number;
  trackViewUrl?: string;
  artworkUrl100?: string;
}

/** Any Apple artwork URL ends in a size segment (`100x100bb.jpg`, `1200x630wp-60.jpg`) that sets the size served. */
export function artwork600(url: string | null | undefined): string | null {
  if (typeof url !== "string" || url.length === 0) return null;
  return url.replace(/\/[^/]*\.(?:jpe?g|png|webp)$/i, "/600x600bb.jpg");
}

function fromItunes(song: ItunesSong): Candidate | null {
  if (song.kind !== "song" || song.trackId === undefined || song.trackName === undefined || song.trackViewUrl === undefined) {
    return null;
  }
  const url = new URL(song.trackViewUrl);
  url.searchParams.delete("uo");
  return {
    providerId: String(song.trackId),
    url: url.toString(),
    title: song.trackName,
    artist: song.artistName ?? "",
    album: song.collectionName ?? null,
    durationMs: typeof song.trackTimeMillis === "number" ? song.trackTimeMillis : null,
    artworkUrl: artwork600(song.artworkUrl100),
    isrc: null,
  };
}

/** iTunes throttles with a 403 as well as a 429. */
async function itunes(fetcher: Fetcher, path: string): Promise<Candidate[]> {
  const answer = await ask(fetcher, `${ITUNES}${path}`, { label: "iTunes", read: "json", refuses: [403, 429] });
  if (answer.kind === "refused") throw new ThrottledError("iTunes", answer.status, answer.retryAfterSeconds);
  if (answer.kind !== "answered") throw answer.error;
  const body = answer.body as { results?: ItunesSong[] };
  const results = Array.isArray(body.results) ? body.results : [];
  return results.map(fromItunes).filter((candidate): candidate is Candidate => candidate !== null);
}

function itunesLookup(fetcher: Fetcher, id: string, storefront: string): Promise<Candidate[]> {
  return itunes(fetcher, `/lookup?id=${encodeURIComponent(id)}&country=${storefront}&entity=song`);
}

function itunesSearch(fetcher: Fetcher, term: string, storefront: string): Promise<Candidate[]> {
  return itunes(fetcher, `/search?term=${encodeURIComponent(term)}&entity=song&country=${storefront}&limit=15`);
}

interface SongJsonLd {
  name?: string;
  url?: string;
  image?: string;
  timeRequired?: string;
  audio?: {
    duration?: string;
    byArtist?: Array<{ name?: string }>;
    inAlbum?: { name?: string };
  };
}

export function parseSongPage(html: string, id: string, storefront: string): Candidate | null {
  const block = /<script[^>]*type="?application\/ld\+json"?[^>]*>([\s\S]*?)<\/script>/i.exec(html)?.[1];
  if (block === undefined) return null;
  let data: SongJsonLd;
  try {
    data = JSON.parse(block) as SongJsonLd;
  } catch {
    return null;
  }
  if (typeof data.name !== "string" || data.name.length === 0) return null;
  const artists = (data.audio?.byArtist ?? []).map((artist) => artist.name).filter((name): name is string => typeof name === "string");
  return {
    providerId: id,
    url: metaContent(html, "og:url") ?? data.url ?? `${WEB}/${storefront}/song/${id}`,
    title: data.name,
    artist: artists.join(", "),
    album: data.audio?.inAlbum?.name ?? null,
    durationMs: isoDurationMs(data.audio?.duration ?? data.timeRequired ?? metaContent(html, "music:song:duration")),
    artworkUrl: artwork600(data.image ?? metaContent(html, "og:image")),
    isrc: null,
  };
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

interface SearchLockup {
  title?: string;
  subtitleLinks?: Array<{ title?: string }> | null;
  contentDescriptor?: { kind?: string; url?: string; identifiers?: { storeAdamID?: string } };
}

interface SearchSection {
  id?: string;
  items?: SearchLockup[];
}

const OTHER_SECTION = /\{"id":"(?!track-section)[a-z-]+-section - [a-z_]+"/g;

/**
 * The whole blob is about 400 kB of JSON, the song section a quarter of that, so the section is cut
 * out and parsed on its own; if the cut isn't valid JSON (the page changed shape), the whole blob is parsed.
 */
function songSection(html: string, start: number, end: number): SearchSection | null {
  const sectionStart = html.indexOf('{"id":"track-section', start);
  if (sectionStart !== -1 && sectionStart < end) {
    OTHER_SECTION.lastIndex = sectionStart + 1;
    const next = OTHER_SECTION.exec(html);
    if (next !== null && next.index < end) {
      try {
        // The sections are siblings in an array: this one ends at the comma before the next.
        return JSON.parse(html.slice(sectionStart, next.index - 1)) as SearchSection;
      } catch {
        // Fall through to the whole blob.
      }
    }
  }
  try {
    const data = JSON.parse(html.slice(start, end)) as { data?: Array<{ data?: { sections?: SearchSection[] } }> };
    const sections = data.data?.[0]?.data?.sections ?? [];
    return sections.find((section) => typeof section.id === "string" && section.id.startsWith("track-section")) ?? null;
  } catch {
    return null;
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
  for (const item of songs?.items ?? []) {
    const descriptor = item.contentDescriptor;
    const id = descriptor?.identifiers?.storeAdamID;
    if (descriptor?.kind !== "song" || id === undefined || descriptor.url === undefined || item.title === undefined) continue;
    candidates.push({
      providerId: id,
      url: descriptor.url,
      title: item.title,
      artist: (item.subtitleLinks ?? []).map((link) => link.title ?? "").filter((name) => name.length > 0).join(", "),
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
  const plausible = hits.filter((hit) => titlesMatch(source.title, hit.title) && artistsMatch(source.artist, hit.artist));
  // Hits carry their titles, so the same literal title goes first at no cost; search order holds within each group.
  const literal = plausible.filter((hit) => sameLiteralTitle(source.title, hit.title));
  const ordered = [...literal, ...plausible.filter((hit) => !literal.includes(hit))].slice(0, MAX_PAGE_CHECKS);
  // One page at a time, stopping at a fit nothing could beat but by length; otherwise rank every fit read.
  const fits: Candidate[] = [];
  for (const hit of ordered) {
    const song = await pages.song(hit.providerId, storefront);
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
  apps: ["apple"],
  secrets: [],
  canRun: canMatchFuzzily,
  async find(details, { apple }) {
    const link = await apple.findRealLink(details);
    return link === null ? { links: [], details: {} } : { links: [link], details: {} };
  },
};
