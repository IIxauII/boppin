export type AppId = "spotify" | "apple" | "deezer" | "youtube" | "amazon" | "soundcloud" | "tidal" | "qobuz" | "audiomack" | "qqmusic" | "bandcamp";

/**
 * How an App link was found.
 * - `source`: the link that was pasted
 * - `isrc`:   exact lookup by ISRC
 * - `fuzzy`:  title + artist + length match, or title + artist + album where an App gives no length
 * - `search`: no confident match, the link opens the App's search
 */
export type MatchKind = "source" | "isrc" | "fuzzy" | "search";

export interface TrackMeta {
  title: string;
  artist: string;
  album: string | null;
  durationMs: number | null;
  artworkUrl: string | null;
  isrc: string | null;
  /**
   * Set by an App that never gives a length. A fuzzy match then compares the album in the length's
   * place; without it a missing length is a gap, and no match.
   */
  noLength?: true;
  /**
   * Set by a source app whose terms don't let a bop keep its details: TIDAL's. They serve only to
   * find the song: the bop takes the details its paste's finders found, and without any makes none.
   */
  notKept?: true;
}

export interface Candidate extends TrackMeta {
  providerId: string;
  url: string;
  /** Deezer only: false when the track can't be played from the caller's region. */
  readable?: boolean;
}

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

export type FindBop = (id: string) => Promise<Bop | null>;

/** `fetch`, injectable so adapters can be tested against recorded responses. */
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export function isRealMatch(match: MatchKind): boolean {
  return match !== "search";
}

/** A real link as a share page swaps it in: which App, and where it opens. */
export type LiveLink = Pick<AppLink, "provider" | "url">;

/** Only the real links. */
export function liveLinks(links: readonly AppLink[]): LiveLink[] {
  return links.filter((link) => isRealMatch(link.match)).map(({ provider, url }) => ({ provider, url }));
}

/** What `/s/<id>/links` answers a share page that comes back from the background. */
export interface LinksAnswer {
  links: LiveLink[];
}

/** What a share page's socket gets, as JSON. */
export type LiveMessage = ({ type: "snapshot" | "link" } & LinksAnswer) | { type: "done" };

/**
 * A paste's request lives up to 30 s after its answer; the lock outlasts it a little. A share page
 * listens that long from loading.
 */
export const LOOK_LOCK_MS = 35 * 1000;
