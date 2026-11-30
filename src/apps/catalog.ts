import { PasteError } from "../lib/errors";
import { titleForSearch } from "../lib/normalize";
import type { Candidate, MatchKind, AppId, AppLink, TrackMeta } from "../types";

/**
 * An exact host (`open.spotify.com`), or `*.` and a domain for its subdomains but not the domain
 * itself: the Content-Security-Policy source form, so a page's policy and boppin's checks read one list.
 */
export type Host = string;

export interface AppInfo {
  id: AppId;
  name: string;
  searchUrl(query: string): string;
  /** An App without any gets no real links. */
  linkHosts?: readonly Host[];
  artworkHosts?: readonly Host[];
}

const q = encodeURIComponent;

/** A share page orders them for its visitor (app-order.ts); this order only settles the Apps no row there names. */
export const CATALOG: readonly AppInfo[] = [
  {
    id: "spotify",
    name: "Spotify",
    searchUrl: (query) => `https://open.spotify.com/search/${q(query)}`,
    linkHosts: ["open.spotify.com"],
    artworkHosts: ["*.scdn.co", "*.spotifycdn.com"],
  },
  {
    id: "apple",
    name: "Apple Music",
    searchUrl: (query) => `https://music.apple.com/de/search?term=${q(query)}`,
    linkHosts: ["music.apple.com", "geo.music.apple.com"],
    artworkHosts: ["*.mzstatic.com"],
  },
  {
    id: "deezer",
    name: "Deezer",
    searchUrl: (query) => `https://www.deezer.com/search/${q(query)}`,
    linkHosts: ["deezer.com", "www.deezer.com"],
    artworkHosts: ["*.dzcdn.net"],
  },
  {
    id: "youtube",
    name: "YouTube Music",
    searchUrl: (query) => `https://music.youtube.com/search?q=${q(query)}`,
    linkHosts: ["music.youtube.com"],
  },
  { id: "tidal", name: "Tidal", searchUrl: (query) => `https://tidal.com/search?q=${q(query)}`, linkHosts: ["tidal.com"] },
  {
    id: "amazon",
    name: "Amazon Music",
    searchUrl: (query) => `https://music.amazon.de/search/${q(query)}`,
    linkHosts: ["music.amazon.com"],
  },
  {
    id: "soundcloud",
    name: "SoundCloud",
    searchUrl: (query) => `https://soundcloud.com/search/sounds?q=${q(query)}`,
    linkHosts: ["soundcloud.com"],
  },
  {
    id: "qobuz",
    name: "Qobuz",
    // The store's search: the player's (play.qobuz.com) shows nothing without a login.
    searchUrl: (query) => `https://www.qobuz.com/de-de/search/tracks/${q(query)}`,
    linkHosts: ["open.qobuz.com"],
  },
  {
    id: "audiomack",
    name: "Audiomack",
    searchUrl: (query) => `https://audiomack.com/search?q=${q(query)}`,
    linkHosts: ["audiomack.com"],
    artworkHosts: ["i.audiomack.com"],
  },
  {
    id: "qqmusic",
    name: "QQ Music",
    searchUrl: (query) => `https://y.qq.com/n/ryqq_v2/search?w=${q(query)}&t=song`,
    linkHosts: ["y.qq.com", "i.y.qq.com"],
    artworkHosts: ["y.gtimg.cn"],
  },
  {
    id: "bandcamp",
    name: "Bandcamp",
    searchUrl: (query) => `https://bandcamp.com/search?q=${q(query)}&item_type=t`,
    // Each artist's page is a subdomain of its own.
    linkHosts: ["*.bandcamp.com"],
    artworkHosts: ["*.bcbits.com"],
  },
];

const BY_ID = new Map<string, AppInfo>(CATALOG.map((app) => [app.id, app]));

export function isAppId(value: string): value is AppId {
  return BY_ID.has(value);
}

export function appName(id: AppId): string {
  return BY_ID.get(id)?.name ?? id;
}

/** Names no App: which services boppin asks behind a paste is its own business, not the visitor's. */
export function musicServiceNotAnswering(): PasteError {
  return new PasteError("source_unavailable", "A music service isn't answering right now. Try again in a minute.");
}

export function searchLink(app: AppId, track: Pick<TrackMeta, "title" | "artist">): AppLink {
  const info = BY_ID.get(app);
  if (info === undefined) throw new Error(`unknown App: ${app}`);
  const query = [track.artist, titleForSearch(track.title)].filter((part) => part.length > 0).join(" ");
  return { provider: app, providerId: null, url: info.searchUrl(query), match: "search" };
}

function matchesHost(host: Host, hostname: string): boolean {
  return host.startsWith("*.") ? hostname.endsWith(host.slice(1)) : hostname === host;
}

export function httpsOn(url: string, hosts: readonly Host[]): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && hosts.some((host) => matchesHost(host, parsed.hostname));
  } catch {
    return false;
  }
}

/**
 * A track link is a button target and a redirect target, so it must be on the app it claims to be
 * on, whatever the app's API or page handed us.
 */
export function onAppHost(link: Pick<AppLink, "provider" | "url">): boolean {
  return httpsOn(link.url, BY_ID.get(link.provider)?.linkHosts ?? []);
}

/** One list: a stored cover doesn't say which App it came from. */
const ANY_APP_ARTWORK: readonly Host[] = CATALOG.flatMap((app) => app.artworkHosts ?? []);

/** Cover art is hot-linked, so no cover off these hosts is stored or shown. */
export function onArtworkHost(url: string): boolean {
  return httpsOn(url, ANY_APP_ARTWORK);
}

export const ARTWORK_SOURCES: readonly string[] = ANY_APP_ARTWORK.map((host) => `https://${host}`);

export function asLink(app: AppId, candidate: Candidate, match: MatchKind): AppLink | null {
  if (!onAppHost({ provider: app, url: candidate.url })) return null;
  return { provider: app, providerId: candidate.providerId, url: new URL(candidate.url).toString(), match };
}
