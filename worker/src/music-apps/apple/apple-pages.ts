import { anyCase } from "@boppin/paste";
import { ask, isoDurationMs, metaContent } from "../../http/http";
import { field, list, text } from "../../lib/json";
import type { Candidate, Fetcher } from "../../lib/types";
import { artwork600 } from "./apple-artwork";

const WEB = "https://music.apple.com";
const SONG_HEAD_LIMIT_BYTES = 96 * 1024;
const SEARCH_PAGE_LIMIT_BYTES = 2 * 1024 * 1024;

export interface ApplePages {
  readonly search: (term: string, storefront: string) => Promise<Candidate[]>;
  /** Null rather than an error for no song: error subclasses don't survive RPC. */
  readonly song: (id: string, storefront: string) => Promise<Candidate | null>;
}

export function applePagesInProcess(fetcher: Fetcher): ApplePages {
  return {
    search: (term, storefront) => fetchSearchPage(fetcher, term, storefront),
    song: (id, storefront) => fetchSongPage(fetcher, id, storefront),
  };
}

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

export function songPageUrl(id: string, storefront: string): string {
  return `${WEB}/${storefront}/song/${id}`;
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
    url: metaContent(html, "og:url") ?? text(field(data, "url")) ?? songPageUrl(id, storefront),
    title,
    artist: artistNames(field(data, "audio", "byArtist"), "name"),
    album: text(field(data, "audio", "inAlbum", "name")),
    durationMs: songDurationMs(data, html),
    artworkUrl: artwork600(field(data, "image") ?? metaContent(html, "og:image")),
    isrc: null,
  };
}

function songDurationMs(data: unknown, html: string): number | null {
  const fromJson = isoDurationMs(field(data, "audio", "duration")) ?? isoDurationMs(field(data, "timeRequired"));
  if (fromJson !== null && fromJson > 0) return fromJson;
  const meta = metaContent(html, "music:song:duration");
  if (meta === null) return null;
  const iso = isoDurationMs(meta);
  if (iso !== null && iso > 0) return iso;
  const trimmed = meta.trim();
  if (!/^\d+(?:\.\d+)?$/u.test(trimmed)) return null;
  const seconds = Number(trimmed);
  return Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 1000) : null;
}

function artistNames(artists: unknown, nameKey: string): string {
  return list(artists)
    .map((artist) => text(field(artist, nameKey)))
    .filter((name) => name !== null)
    .join(", ");
}

export async function fetchSongPage(fetcher: Fetcher, id: string, storefront: string): Promise<Candidate | null> {
  const answer = await ask(fetcher, songPageUrl(encodeURIComponent(id), storefront), {
    label: "music.apple.com",
    read: { until: "</head>", maxBytes: SONG_HEAD_LIMIT_BYTES },
  });
  if (answer.kind === "missing") return null;
  if (answer.kind !== "answered") throw answer.error;
  return parseSongPage(answer.body, id, storefront);
}

const OTHER_SECTION = /\{"id":"(?!track-section)[a-z-]+-section - [a-z_]+"/gu;

/** The whole blob is about 400 kB of JSON and the song section a quarter of that, so only the section is parsed. */
function songSection(html: string, start: number, end: number): unknown {
  const sectionStart = html.indexOf('{"id":"track-section', start);
  if (sectionStart !== -1 && sectionStart < end) {
    OTHER_SECTION.lastIndex = sectionStart + 1;
    const next = OTHER_SECTION.exec(html);
    if (next !== null && next.index < end) {
      try {
        // Leaves out the comma between the two sections.
        return JSON.parse(html.slice(sectionStart, next.index - 1));
      } catch {
        // The page changed shape, so the whole blob is parsed.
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
