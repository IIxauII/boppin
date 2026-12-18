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
  /** Also stored as the link's key in the pasted-link index, so a new form misses the old rows. */
  readonly canonical: string;
}

export interface ShortOf<A extends string> {
  readonly kind: "short";
  readonly musicApp: A;
  readonly url: string;
  readonly canonical: string;
}

export type LinkRead =
  | { readonly kind: "track"; readonly id: string; readonly storefront?: string | null }
  | { readonly kind: "short"; readonly url: string }
  | { readonly kind: "other-page" }
  | { readonly kind: "no-song" }
  | { readonly kind: "no-path" };

export interface ShortLinkRoute {
  /** Nothing outside these hosts is fetched, so a short link can't send the Worker to any address it likes. */
  readonly hops?: RegExp;
  readonly page?: { readonly hosts: RegExp; readonly trackUrl: RegExp };
}

interface LinkFacts<Read extends LinkRead> {
  readonly read: (link: LinkUrl) => Read | null;
  readonly readUri?: (text: string) => Read | null;
  readonly canonical: (id: string) => string;
}

type ShortLinkRead = Extract<LinkRead, { kind: "short" | "no-path" }>;

export type SourceMusicAppLinks =
  | (LinkFacts<Exclude<LinkRead, ShortLinkRead>> & { readonly shortLinks?: undefined })
  | (LinkFacts<LinkRead> & { readonly shortLinks: ShortLinkRoute });

function table<K extends MusicAppId>(entries: { [P in K]: SourceMusicAppLinks }): { [P in K]: SourceMusicAppLinks } {
  return entries;
}

// The landing page and the refusals name the music apps in this order.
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

/** Holds the music apps a deployment switches off too, so a paste from one is still recognised before it is refused. */
export const SOURCE_MUSIC_APP_LINKS: { readonly [P in SourceMusicAppId]: SourceMusicAppLinks } = LINKS;

export const SOURCE_MUSIC_APP_IDS: readonly SourceMusicAppId[] = keysOf(LINKS);
