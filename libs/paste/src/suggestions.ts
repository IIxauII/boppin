import { RULES } from "@boppin/look/rules";

export interface SongRow {
  link: string;
  title: string;
  artist: string;
  /** Only when another row has the same title and artist, to tell the two apart. */
  album: string | null;
  cover: string | null;
}

export type SuggestRefusal = "limit" | "down";

/** From #143's limits. The landing script holds itself to it too, to save the request. */
export const SUGGEST_MIN_CHARS = RULES.songSearchLetters.value;
