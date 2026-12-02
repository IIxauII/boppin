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
  musicApp: MusicAppId;
  trackId: string | null;
  url: string;
  match: MatchKind;
}

export interface Recording {
  id: string;
  isrc: string | null;
  title: string;
  artist: string;
  album: string | null;
  durationMs: number | null;
  artworkUrl: string | null;
  createdAt: number;
  checkedAt: number;
}

export interface Bop {
  recording: Recording;
  links: MusicAppLink[];
}

export function isRealMatch(match: MatchKind): boolean {
  return match !== "search";
}
