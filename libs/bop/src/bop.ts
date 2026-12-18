import type { MusicAppId } from "@boppin/catalog";

/**
 * How a music app link was found.
 * - `source`: the link that was pasted
 * - `isrc`:   exact lookup by ISRC
 * - `fuzzy`:  title + artist + length match, or title + artist + album where a music app gives no length
 * - `search`: no confident match, the link opens the music app's search
 */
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
