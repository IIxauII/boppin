import type { Bop } from "@boppin/bop";

export interface TrackMeta {
  readonly title: string;
  readonly artist: string;
  readonly album: string | null;
  readonly durationMs: number | null;
  readonly artworkUrl: string | null;
  readonly isrc: string | null;
  /** For a music app that never gives a length: a fuzzy match compares the album, where a mere gap is no match. */
  readonly noLength?: true;
  /** TIDAL's terms don't let a bop keep its details, so they serve only to find the song. */
  readonly notKept?: true;
}

export interface Candidate extends TrackMeta {
  readonly trackId: string;
  readonly url: string;
  /** Deezer's: false when the track can't be played from the caller's region. */
  readonly readable?: boolean | undefined;
}

export type FindBop = (id: string) => Promise<Bop | null>;

export type SharedCache = Readonly<Pick<Cache, "match" | "put">>;

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
