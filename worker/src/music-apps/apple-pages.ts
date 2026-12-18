/** Apple Music's public pages, read when the iTunes API doesn't answer. */
import { anyCase } from "@boppin/paste";
import { ask, isoDurationMs, metaContent } from "../lib/http";
import { field, list, text } from "../lib/json";
import type { Candidate, Fetcher } from "../types";
import { artwork600 } from "./apple-artwork";

const WEB = "https://music.apple.com";
const SONG_HEAD_LIMIT_BYTES = 96 * 1024;
const SEARCH_PAGE_LIMIT_BYTES = 2 * 1024 * 1024;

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
  const answer = await ask(fetcher, songPageUrl(encodeURIComponent(id), storefront), {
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
