// A song search makes no bop by itself: it answers with Suggestions, and picking one pastes its
// Deezer link through the paste path (#144). Nothing is kept between calls (#161).

import { describe } from "./lib/log";
import { searchSongs, type SongHit } from "./apps/deezer";
import type { Fetcher } from "./types";

export interface SongRow {
  link: string;
  title: string;
  artist: string;
  /** Only when another row has the same title and artist, to tell the two apart. */
  album: string | null;
  cover: string | null;
}

/**
 * Never throws: rows, none for too few characters or when nothing fits, "limit" for a visitor past
 * their limit, and "down" while Deezer fails or throttles. The panel words each (#228).
 */
export type SongSuggest = (words: string) => Promise<SongRow[] | SuggestRefusal>;

export type SuggestRefusal = "limit" | "down";

/** From #143's limits. The landing script holds itself to it too, to save the request. */
export const SUGGEST_MIN_CHARS = 3;
const SUGGEST_HITS = 5;

export interface SongSuggestDeps {
  fetcher: Fetcher;
  allowed(): Promise<boolean>;
  throttled(): Promise<boolean>;
  log(entry: Record<string, unknown>): void;
}

/**
 * The typed words are never logged or kept: the log line holds only their length, the count and
 * Deezer's error. A call Deezer's throttling turns away is not counted against the visitor (`allowed`).
 */
export function songSuggest(deps: SongSuggestDeps): SongSuggest {
  return async (words) => {
    const chars = [...words].length;
    if (chars < SUGGEST_MIN_CHARS) return [];
    if (await deps.throttled()) return "down";
    if (!(await deps.allowed())) return "limit";
    let hits: SongHit[];
    try {
      hits = await searchSongs(deps.fetcher, words, SUGGEST_HITS);
    } catch (error) {
      deps.log({ event: "song_suggest_failed", chars, error: withoutWords(error, words) });
      return "down";
    }
    deps.log({ event: "song_suggest", chars, hits: hits.length });
    return songRows(hits);
  };
}

/** A runtime's fetch error may quote the request's address, which holds the words. */
function withoutWords(error: unknown, words: string): string {
  return [words, encodeURIComponent(words)].reduce((text, form) => text.replaceAll(form, "<words>"), describe(error));
}

/**
 * One row per ISRC, the first hit of each in Deezer's order: a song on a single, an album and a
 * compilation is one song, and the paste path would make the same bop of each. A hit without an
 * ISRC could make no bop, so it is left out.
 */
function songRows(hits: readonly SongHit[]): SongRow[] {
  const seen = new Set<string>();
  const kept: SongHit[] = [];
  for (const hit of hits) {
    if (hit.isrc === null || seen.has(hit.isrc)) continue;
    seen.add(hit.isrc);
    kept.push(hit);
  }
  const titleAndArtist = kept.map((hit) => `${hit.title.toLowerCase()}\u0000${hit.artist.toLowerCase()}`);
  const counts = new Map<string, number>();
  for (const key of titleAndArtist) counts.set(key, (counts.get(key) ?? 0) + 1);
  return kept.map((hit, i) => ({
    link: hit.link,
    title: hit.title,
    artist: hit.artist,
    album: (counts.get(titleAndArtist[i] as string) ?? 0) > 1 ? hit.album : null,
    cover: hit.cover,
  }));
}
