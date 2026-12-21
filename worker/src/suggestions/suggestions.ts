import { readPasteBox, refused, SUGGEST_MIN_CHARS, type SuggestionsAnswer } from "@boppin/paste";
import type { SongSuggest } from "./song-search";

/** Throws a Refusal for words too short, and for a Song search that found no answer. */
export async function suggestionsFor(text: string, ownHost: string, suggest: SongSuggest): Promise<SuggestionsAnswer> {
  const read = readPasteBox(text, ownHost);
  if (read.kind !== "words") return { kind: read.kind, songs: [] };
  if (Array.from(read.text).length < SUGGEST_MIN_CHARS)
    throw refused("songSearchShort", { letters: String(SUGGEST_MIN_CHARS) });
  const songs = await suggest(read.text);
  if (typeof songs === "string") throw refused(songs === "limit" ? "songSearchLimit" : "songSearchDown");
  return { kind: "words", songs };
}
