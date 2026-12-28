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

/** A Content-Security-Policy takes this list too, so `*.` covers a domain's subdomains but not the domain itself. */
export type Host = string;

export interface MusicAppInfo {
  readonly id: MusicAppId;
  readonly name: string;
  readonly searchUrl: (query: string) => string;
  readonly linkHosts?: readonly Host[];
  readonly artworkHosts?: readonly Host[];
}

const q = encodeURIComponent;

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
    // The player's search (play.qobuz.com) shows nothing without a login.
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

export function hasSubdomain(host: string, suffix: string): boolean {
  return host.length > suffix.length && host.endsWith(suffix) && !host.startsWith(".") && !host.includes("..");
}

function matchesHost(host: Host, hostname: string): boolean {
  if (!host.startsWith("*.")) return hostname === host;
  return hasSubdomain(hostname, host.slice(1));
}

const PLAIN_HTTPS_AUTHORITY = /^https:\/\/([^/?#\s]+)(?:[/?#]|$)/iu;
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/iu;
const PROTOCOL_RELATIVE = /^[/\\]{2}/u;

/** WHATWG URL strips `:443` and empty `@`, so check the raw authority to match the boppin apps. */
export function plainHttpsUrl(url: string, base?: string): URL | null {
  if (base !== undefined) {
    const raw = url.trim();
    if (raw === "" || !URL.canParse(raw, base)) return null;
    if (HAS_SCHEME.test(raw)) return plainHttpsUrl(raw);
    if (PROTOCOL_RELATIVE.test(raw)) return plainHttpsUrl(`https://${raw.slice(2)}`);
    return plainHttpsUrl(new URL(raw, base).toString());
  }
  if (url !== url.trim()) return null;
  const authority = PLAIN_HTTPS_AUTHORITY.exec(url)?.[1];
  if (authority === undefined || /[@:\\]/u.test(authority) || !URL.canParse(url)) return null;
  const parsed = new URL(url);
  return parsed.protocol === "https:" &&
    parsed.hostname !== "" &&
    parsed.username === "" &&
    parsed.password === "" &&
    parsed.port === ""
    ? parsed
    : null;
}

export function httpsOn(url: string, hosts: readonly Host[]): boolean {
  const parsed = plainHttpsUrl(url);
  return parsed !== null && hosts.some((host) => matchesHost(host, parsed.hostname));
}

/** A track link is a redirect target, and a music app's API or page could hand boppin one that leads elsewhere. */
export function onMusicAppHost(link: { readonly musicApp: MusicAppId; readonly url: string }): boolean {
  return httpsOn(link.url, BY_ID.get(link.musicApp)?.linkHosts ?? []);
}

/** A stored cover doesn't say which music app it came from. */
const ANY_MUSIC_APP_ARTWORK: readonly Host[] = CATALOG.flatMap((musicApp) => musicApp.artworkHosts ?? []);

/** Covers are hot-linked, so one off these hosts is never stored or shown. */
export function onArtworkHost(url: string): boolean {
  return httpsOn(url, ANY_MUSIC_APP_ARTWORK);
}

export function safeArtwork(url: string | null): string | null {
  return url !== null && onArtworkHost(url) ? new URL(url).toString() : null;
}

export const ARTWORK_SOURCES: readonly string[] = ANY_MUSIC_APP_ARTWORK.map((host) => `https://${host}`);
