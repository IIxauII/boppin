import { RULES } from "@boppin/look/rules";

export interface SongRow {
  readonly link: string;
  readonly title: string;
  readonly artist: string;
  /** Only when another row has the same title and artist, to tell the two apart. */
  readonly album: string | null;
  readonly cover: string | null;
}

export type SuggestRefusal = "limit" | "down";

/** From #143's limits. The landing script holds itself to it too, to save the request. */
export const SUGGEST_MIN_CHARS = RULES.songSearchLetters.value;
