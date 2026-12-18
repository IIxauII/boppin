export type MusicAppId =
  | "spotify"
  | "apple"
  | "deezer"
  | "youtube"
  | "amazon"
  | "soundcloud"
  | "tidal"
  | "qobuz"
  | "audiomack"
  | "qqmusic"
  | "bandcamp";

/**
 * An exact host (`open.spotify.com`), or `*.` and a domain for its subdomains but not the domain
 * itself: the Content-Security-Policy source form, so a page's policy and boppin's checks read one list.
 */
export type Host = string;

export interface MusicAppInfo {
  readonly id: MusicAppId;
  readonly name: string;
  readonly searchUrl: (query: string) => string;
  /** A music app without any gets no real links. */
  readonly linkHosts?: readonly Host[];
  readonly artworkHosts?: readonly Host[];
}

const q = encodeURIComponent;

/** A bop page orders them for its reader (music-app-order.ts); this order only settles the music apps no row there names. */
export const CATALOG: readonly MusicAppInfo[] = [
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
  {
    id: "tidal",
    name: "Tidal",
    searchUrl: (query) => `https://tidal.com/search?q=${q(query)}`,
    linkHosts: ["tidal.com"],
  },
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

const BY_ID = new Map<string, MusicAppInfo>(CATALOG.map((musicApp) => [musicApp.id, musicApp]));

export function isMusicAppId(value: string): value is MusicAppId {
  return BY_ID.has(value);
}

export function musicAppName(id: MusicAppId): string {
  return BY_ID.get(id)?.name ?? id;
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
 * A track link is a button target and a redirect target, so it must be on the music app it claims to be
 * on, whatever the music app's API or page handed us.
 */
export function onMusicAppHost(link: { readonly musicApp: MusicAppId; readonly url: string }): boolean {
  return httpsOn(link.url, BY_ID.get(link.musicApp)?.linkHosts ?? []);
}

/** One list: a stored cover doesn't say which music app it came from. */
const ANY_MUSIC_APP_ARTWORK: readonly Host[] = CATALOG.flatMap((musicApp) => musicApp.artworkHosts ?? []);

/** Cover art is hot-linked, so no cover off these hosts is stored or shown. */
export function onArtworkHost(url: string): boolean {
  return httpsOn(url, ANY_MUSIC_APP_ARTWORK);
}

export const ARTWORK_SOURCES: readonly string[] = ANY_MUSIC_APP_ARTWORK.map((host) => `https://${host}`);
