import type { MusicAppId } from "@boppin/catalog";

export type MatchKind = "source" | "isrc" | "fuzzy" | "search";

export interface MusicAppLink {
  readonly musicApp: MusicAppId;
  readonly trackId: string | null;
  readonly url: string;
  readonly match: MatchKind;
}

export interface Recording {
  readonly id: string;
  readonly isrc: string | null;
  readonly title: string;
  readonly artist: string;
  readonly album: string | null;
  readonly durationMs: number | null;
  readonly artworkUrl: string | null;
  readonly createdAt: number;
  readonly checkedAt: number;
}

export interface Bop {
  readonly recording: Recording;
  readonly links: readonly MusicAppLink[];
}

export function isRealMatch(match: MatchKind): boolean {
  return match !== "search";
}
