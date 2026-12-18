import type { Bop } from "@boppin/bop";

export interface TrackMeta {
  readonly title: string;
  readonly artist: string;
  readonly album: string | null;
  readonly durationMs: number | null;
  readonly artworkUrl: string | null;
  readonly isrc: string | null;
  /**
   * Set by a music app that never gives a length. A fuzzy match then compares the album in the length's
   * place; without it a missing length is a gap, and no match.
   */
  readonly noLength?: true;
  /**
   * Set by a source music app whose terms don't let a bop keep its details: TIDAL's. They serve only to
   * find the song: the bop takes the details its paste's finders found, and without any makes none.
   */
  readonly notKept?: true;
}

export interface Candidate extends TrackMeta {
  readonly trackId: string;
  readonly url: string;
  /** Deezer only: false when the track can't be played from the caller's region. */
  readonly readable?: boolean | undefined;
}

export type FindBop = (id: string) => Promise<Bop | null>;

/** What one data centre's isolates share, as far as the Worker uses it. */
export type SharedCache = Readonly<Pick<Cache, "match" | "put">>;

/** `fetch`, injectable so adapters can be tested against recorded responses. */
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
