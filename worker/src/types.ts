import type { Bop } from "@boppin/bop";

export interface TrackMeta {
  title: string;
  artist: string;
  album: string | null;
  durationMs: number | null;
  artworkUrl: string | null;
  isrc: string | null;
  /**
   * Set by a music app that never gives a length. A fuzzy match then compares the album in the length's
   * place; without it a missing length is a gap, and no match.
   */
  noLength?: true;
  /**
   * Set by a source music app whose terms don't let a bop keep its details: TIDAL's. They serve only to
   * find the song: the bop takes the details its paste's finders found, and without any makes none.
   */
  notKept?: true;
}

export interface Candidate extends TrackMeta {
  trackId: string;
  url: string;
  /** Deezer only: false when the track can't be played from the caller's region. */
  readable?: boolean | undefined;
}

export type FindBop = (id: string) => Promise<Bop | null>;

/** What one data centre's isolates share, as far as the Worker uses it. */
export type SharedCache = Pick<Cache, "match" | "put">;

/** `fetch`, injectable so adapters can be tested against recorded responses. */
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
