import type { MusicAppId } from "@boppin/catalog";
import { keysOf } from "./keys-of";
import type { LinkUrl } from "./link-url";
import { appleLinks } from "./music-apps/apple";
import { audiomackLinks } from "./music-apps/audiomack";
import { bandcampLinks } from "./music-apps/bandcamp";
import { deezerLinks } from "./music-apps/deezer";
import { qqMusicLinks } from "./music-apps/qqmusic";
import { spotifyLinks } from "./music-apps/spotify";
import { tidalLinks } from "./music-apps/tidal";
import { youTubeLinks } from "./music-apps/youtube";

export interface TrackOf<A extends string> {
  readonly kind: "track";
  readonly musicApp: A;
  readonly id: string;
  readonly storefront: string | null;
  /** Also the link's key in the pasted-link index. */
  readonly canonical: string;
}

export interface ShortOf<A extends string> {
  readonly kind: "short";
  readonly musicApp: A;
  readonly url: string;
  readonly canonical: string;
}

/** What a source music app makes of a link that is its own. The link reader words what the person who pasted is told. */
export type LinkRead =
  | { readonly kind: "track"; readonly id: string; readonly storefront?: string | null }
  | { readonly kind: "short"; readonly url: string }
  /** An album, a playlist, an artist: a page of the music app that isn't one song. */
  | { readonly kind: "other-page" }
  | { readonly kind: "no-song" }
  /** A short-link host with no path: a host boppin knows, with nothing to read. */
  | { readonly kind: "no-path" };

export interface ShortLinkRoute {
  /** A short link may bounce between these hosts before it lands on a track; nothing else is fetched. */
  readonly hops?: RegExp;
  /** Only `hosts` answer with a landing page worth reading, for the first link `trackUrl` finds in it. */
  readonly page?: { readonly hosts: RegExp; readonly trackUrl: RegExp };
}

interface LinkFacts<Read extends LinkRead> {
  /** Null when the link isn't on one of the music app's hosts. */
  readonly read: (link: LinkUrl) => Read | null;
  /** For a music app whose links have a form that is no URL. Null when `text` isn't in it. */
  readonly readUri?: (text: string) => Read | null;
  /** `id` as `read` gave it. */
  readonly canonical: (id: string) => string;
}

type ShortLinkRead = Extract<LinkRead, { kind: "short" | "no-path" }>;

/** Only a music app that gives a short-link route may read a link as a short one: the expander has a route for every short link. */
export type SourceMusicAppLinks =
  | (LinkFacts<Exclude<LinkRead, ShortLinkRead>> & { readonly shortLinks?: undefined })
  | (LinkFacts<LinkRead> & { readonly shortLinks: ShortLinkRoute });

/** Keyed by music app, so none has two rows. A source music app is a music app of the Catalog. */
function table<K extends MusicAppId>(entries: { [P in K]: SourceMusicAppLinks }): { [P in K]: SourceMusicAppLinks } {
  return entries;
}

// In the order the landing page's description (`src/paste-instead.ts`) and what to paste instead after a refusal (the Worker's) name the switched-on ones.
const LINKS = table({
  spotify: spotifyLinks,
  apple: appleLinks,
  deezer: deezerLinks,
  tidal: tidalLinks,
  audiomack: audiomackLinks,
  qqmusic: qqMusicLinks,
  bandcamp: bandcampLinks,
  youtube: youTubeLinks,
});

export type SourceMusicAppId = keyof typeof LINKS;

/**
 * How every source music app boppin has reads its links. The link reader goes by this table, not by which
 * source music apps a deployment switches on: a paste from one left out is still recognised, and refused
 * where the paste is made.
 */
export const SOURCE_MUSIC_APP_LINKS: { readonly [P in SourceMusicAppId]: SourceMusicAppLinks } = LINKS;

/** Every source music app, in the table's order. */
export const SOURCE_MUSIC_APP_IDS: readonly SourceMusicAppId[] = keysOf(LINKS);
