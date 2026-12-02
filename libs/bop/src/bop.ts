import type { AppId } from "@boppin/catalog";

/**
 * How an App link was found.
 * - `source`: the link that was pasted
 * - `isrc`:   exact lookup by ISRC
 * - `fuzzy`:  title + artist + length match, or title + artist + album where an App gives no length
 * - `search`: no confident match, the link opens the App's search
 */
export type MatchKind = "source" | "isrc" | "fuzzy" | "search";

export interface AppLink {
  provider: AppId;
  providerId: string | null;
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
  links: AppLink[];
}

export function isRealMatch(match: MatchKind): boolean {
  return match !== "search";
}
