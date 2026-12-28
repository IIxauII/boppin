import { onArtworkHost } from "@boppin/catalog";
import { describe, type Log } from "../lib/log";
import { searchSongs, type SongHit } from "../music-apps/deezer";
import type { Fetcher } from "../lib/types";
import { SUGGEST_MIN_CHARS, type SongRow, type SuggestRefusal } from "@boppin/paste";

export type SongSuggest = (words: string) => Promise<SongRow[] | SuggestRefusal>;

const SUGGEST_HITS = 5;

export interface SongSuggestDeps {
  readonly fetcher: Fetcher;
  readonly allowed: () => Promise<boolean>;
  readonly throttled: () => Promise<boolean>;
  readonly log: Log;
}

/** The typed words are private, so they are never logged or kept. */
export function songSuggest(deps: SongSuggestDeps): SongSuggest {
  return async (words) => {
    const chars = Array.from(words).length;
    if (chars < SUGGEST_MIN_CHARS) return [];
    // Before `allowed`, which counts the call against the visitor.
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

const titleAndArtist = (hit: SongHit) => `${hit.title.toLowerCase()}\u0000${hit.artist.toLowerCase()}`;

function safeCover(url: string | null): string | null {
  return url !== null && onArtworkHost(url) ? new URL(url).toString() : null;
}

/** Hits that share an ISRC would all make the same bop, and a hit without one could make none. */
export function songRows(hits: readonly SongHit[]): SongRow[] {
  const seen = new Set<string>();
  const kept: SongHit[] = [];
  for (const hit of hits) {
    if (hit.isrc === null || seen.has(hit.isrc)) continue;
    seen.add(hit.isrc);
    kept.push(hit);
  }
  const counts = new Map<string, number>();
  for (const hit of kept) counts.set(titleAndArtist(hit), (counts.get(titleAndArtist(hit)) ?? 0) + 1);
  return kept.map((hit) => ({
    link: hit.link,
    title: hit.title,
    artist: hit.artist,
    album: (counts.get(titleAndArtist(hit)) ?? 0) > 1 ? hit.album : null,
    cover: safeCover(hit.cover),
  }));
}
