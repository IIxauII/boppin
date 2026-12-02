import type { LinkUrl } from "./lib/link-url";
import { appleLinks, type AppleLook } from "./apps/apple";
import { audiomackLinks, audiomackLook } from "./apps/audiomack";
import { bandcampLinks, bandcampLook } from "./apps/bandcamp";
import { deezerLinks, deezerLook } from "./apps/deezer";
import { qqMusicLinks, qqMusicLook } from "./apps/qqmusic";
import { spotifyLinks, spotifyLook } from "./apps/spotify";
import { TIDAL_SECRETS, tidalLinks, type TidalLook } from "./apps/tidal";
import { YOUTUBE_SECRETS, youTubeLinks, youTubeLook } from "./apps/youtube";
import type { NeedsSecrets, SecretValues } from "./secrets";
import type { AppId } from "@boppin/catalog";
import type { AppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "./types";

export interface TrackOf<P extends string> {
  kind: "track";
  provider: P;
  id: string;
  storefront: string | null;
  /** Also the link's key in the pasted-link index. */
  canonical: string;
}

export interface ShortOf<P extends string> {
  kind: "short";
  provider: P;
  url: string;
  canonical: string;
}

/** What a source app makes of a link that is its own. The link reader words what the visitor is told. */
export type LinkRead =
  | { kind: "track"; id: string; storefront?: string | null }
  | { kind: "short"; url: string }
  /** An album, a playlist, an artist: a page of the App that isn't one song. */
  | { kind: "other-page" }
  | { kind: "no-song" }
  /** A short-link host with no path: a host boppin knows, with nothing to read. */
  | { kind: "no-path" };

export interface ShortLinkRoute {
  /** A short link may bounce between these hosts before it lands on a track; nothing else is fetched. */
  hops?: RegExp;
  /** Only `hosts` answer with a landing page worth reading, for the first link `trackUrl` finds in it. */
  page?: { hosts: RegExp; trackUrl: RegExp };
}

interface LinkFacts<Read extends LinkRead> {
  /** Null when the link isn't on one of the App's hosts. */
  read(link: LinkUrl): Read | null;
  /** For an App whose links have a form that is no URL. Null when `text` isn't in it. */
  readUri?(text: string): Read | null;
  /** `id` as `read` gave it. */
  canonical(id: string): string;
}

type ShortLinkRead = Extract<LinkRead, { kind: "short" | "no-path" }>;

/** Only an App that gives a short-link route may read a link as a short one: the expander has a route for every short link. */
export type SourceAppLinks = (LinkFacts<Exclude<LinkRead, ShortLinkRead>> & { shortLinks?: undefined }) | (LinkFacts<LinkRead> & { shortLinks: ShortLinkRoute });

export interface SourceApp<P extends string = SourceAppId> extends NeedsSecrets {
  id: P;
  links: SourceAppLinks;
  /**
   * Throws a `PasteError` with the visitor's message when the App has no song at the link or isn't
   * answering; any other throw is the App failing.
   *
   * A method, not a function-typed property: only a method's parameters are compared both ways, which
   * lets one App's entry sit in a list of all. The `source` step's find by `id` keeps another App's
   * track away from it.
   */
  source(track: TrackOf<P>, tools: SourceAppTools): Promise<{ meta: TrackMeta; link: AppLink }>;
}

/** Requests through `fetcher`, `apple` and `tidal` are counted. */
export interface SourceAppTools {
  fetcher: Fetcher;
  apple: AppleLook;
  /** Holds the Tidal finder's token. */
  tidal: TidalLook;
  /** The source app's own, by the names it gave. */
  secrets: SecretValues;
  log(entry: Record<string, unknown>): void;
}

/** Keyed by App, so a row's `id` is its key and none has two. A source app is an App of the Catalog. */
function table<K extends AppId>(entries: { [P in K]: SourceApp<P> }): { [P in K]: SourceApp<P> } {
  return entries;
}

// In the order the "Paste a ... song link" message and the landing page's description name the switched-on ones (`src/ui/paste-instead.ts`).
const ENTRIES = table({
  spotify: { id: "spotify", secrets: [], links: spotifyLinks, source: (track, { fetcher }) => spotifyLook(fetcher).source(track) },
  apple: { id: "apple", secrets: [], links: appleLinks, source: (track, { apple }) => apple.source(track) },
  deezer: { id: "deezer", secrets: [], links: deezerLinks, source: (track, { fetcher }) => deezerLook(fetcher).source(track) },
  tidal: { id: "tidal", secrets: TIDAL_SECRETS, links: tidalLinks, source: (track, { tidal, secrets }) => tidal.source(track, secrets) },
  audiomack: { id: "audiomack", secrets: [], links: audiomackLinks, source: (track, { fetcher }) => audiomackLook(fetcher).source(track) },
  qqmusic: { id: "qqmusic", secrets: [], links: qqMusicLinks, source: (track, { fetcher, log }) => qqMusicLook(fetcher, log).source(track) },
  bandcamp: { id: "bandcamp", secrets: [], links: bandcampLinks, source: (track, { fetcher }) => bandcampLook(fetcher).source(track) },
  youtube: { id: "youtube", secrets: YOUTUBE_SECRETS, links: youTubeLinks, source: (track, { fetcher, secrets, log }) => youTubeLook(fetcher, secrets, log).source(track) },
});

export type SourceAppId = keyof typeof ENTRIES;

/**
 * Every source app boppin has. Each `env` gives its own through `switchedOn` (`src/secrets.ts`): a
 * paste from one left out is refused like a paste from an App boppin can't read from. Its link is
 * still recognised: the link reader goes by this list, not by an `env`'s.
 */
export const SOURCE_APPS: readonly SourceApp[] = Object.values(ENTRIES);
