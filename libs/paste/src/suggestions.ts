import { RULES } from "@boppin/look/rules";

export interface SongRow {
  readonly link: string;
  readonly title: string;
  readonly artist: string;
  readonly album: string | null;
  readonly cover: string | null;
}

export type SuggestRefusal = "limit" | "down";

export const SUGGEST_MIN_CHARS = RULES.songSearchLetters.value;
