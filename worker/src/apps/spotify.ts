/**
 * How boppin reaches Spotify: its public track page, and its embed page when that one fails, with
 * no API and no account. Spotify is only ever a source: boppin doesn't look for real links here.
 */
import { PasteError, musicServiceNotAnswering } from "../lib/errors";
import { ask, metaContent } from "../lib/http";
import { field } from "../lib/json";
import type { SourceAppLinks, TrackOf } from "../source-apps";
import type { AppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "../types";

const HOSTS = new Set(["open.spotify.com", "play.spotify.com"]);
const SHORT_HOSTS = new Set(["spotify.link", "spotify.app.link"]);
const OTHER_PAGES = new Set(["album", "playlist", "artist", "episode", "show", "user", "audiobook"]);

export const spotifyLinks: SourceAppLinks = {
  read({ host, segments }) {
    if (SHORT_HOSTS.has(host)) return segments.length >= 1 ? { kind: "short", url: `https://${host}/${segments.join("/")}` } : { kind: "no-path" };
    if (!HOSTS.has(host)) return null;
    const rest = segments.filter((segment, index) => !(index < 2 && (/^intl-[a-z-]+$/i.test(segment) || segment === "embed")));
    const [type, id] = rest;
    if (type === "track" && id !== undefined && /^[0-9A-Za-z]{22}$/.test(id)) return { kind: "track", id };
    return type !== undefined && OTHER_PAGES.has(type) ? { kind: "other-page" } : { kind: "no-song" };
  },
  readUri(text) {
    const id = /^spotify:track:([0-9A-Za-z]{22})$/.exec(text)?.[1];
    if (id !== undefined) return { kind: "track", id };
    return /^spotify:[a-z]+:/.test(text) ? { kind: "other-page" } : null;
  },
  canonical: (id) => `https://open.spotify.com/track/${id}`,
  // Its short links stay on its own hosts.
  shortLinks: {
    hops: /^(spotify\.link|spotify\.app\.link|open\.spotify\.com)$/,
    page: { hosts: /^(spotify\.link|spotify\.app\.link)$/, trackUrl: /https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/[0-9A-Za-z]{22}/ },
  },
};

export function spotifyLook(fetcher: Fetcher): SpotifyLook {
  return {
    async source(track) {
      const meta = await getTrack(fetcher, track.id);
      // The page's details carry no URL, so the source link is the pasted link itself: its ID was validated by the parser.
      const link: AppLink = { provider: "spotify", providerId: track.id, url: spotifyLinks.canonical(track.id), match: "source" };
      return { meta, link };
    },
  };
}

export interface SpotifyLook {
  source(track: TrackOf<"spotify">): Promise<{ meta: TrackMeta; link: AppLink }>;
}

// The track page puts its Open Graph tags in the first ~10 kB of a ~280 kB document.
const HEAD_LIMIT_BYTES = 96 * 1024;

/** The page serves its `og:`/`music:` tags to non-browser user agents; a browser UA gets the web player shell instead. */
export function parseTrackPage(html: string): TrackMeta | null {
  const title = metaContent(html, "og:title");
  const type = metaContent(html, "og:type");
  if (title === null || title.length === 0 || (type !== null && type !== "music.song")) return null;

  // og:description is "Artist · Album · Song · Year".
  const description = (metaContent(html, "og:description") ?? "").split(" · ");
  const artist = metaContent(html, "music:musician_description") ?? description[0] ?? "";
  const album = description.length >= 3 ? (description[1] ?? null) : null;
  const seconds = Number(metaContent(html, "music:duration"));

  return {
    title,
    artist,
    album,
    durationMs: Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null,
    artworkUrl: metaContent(html, "og:image"),
    isrc: null,
  };
}

// The embed page is about 10 kB, most of it its one data script at the end of `<body>`.
const EMBED_LIMIT_BYTES = 64 * 1024;

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/**
 * The embed page's details are in its Next.js data script: no album, no ISRC. For an ID no track
 * has, the page still answers 200 and says 404 inside that script.
 */
function parseEmbedPage(html: string): TrackMeta | null {
  const block = /<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i.exec(html)?.[1];
  if (block === undefined) return null;
  let data: unknown;
  try {
    data = JSON.parse(block);
  } catch {
    return null;
  }
  const page = field(field(data, "props"), "pageProps");
  if (field(page, "status") === 404) throw noSuchSong();
  const track = field(field(field(page, "state"), "data"), "entity");
  const title = field(track, "name");
  const type = field(track, "type");
  if (typeof title !== "string" || title.length === 0 || (type !== undefined && type !== "track")) return null;

  const artists = list(field(track, "artists"))
    .map((artist) => field(artist, "name"))
    .filter((name): name is string => typeof name === "string" && name.length > 0);
  const duration = field(track, "duration");

  // The sizes come in no order: 300, 64, 640 on the recorded page.
  let cover: string | null = null;
  let coverWidth = -1;
  for (const image of list(field(field(track, "visualIdentity"), "image"))) {
    const url = field(image, "url");
    const width = field(image, "maxWidth");
    if (typeof url === "string" && (typeof width === "number" ? width : 0) > coverWidth) {
      cover = url;
      coverWidth = typeof width === "number" ? width : 0;
    }
  }

  return {
    title,
    // Joined as the track page joins them, so a paste reads the same by either route.
    artist: artists.join(", "),
    album: null,
    durationMs: typeof duration === "number" && duration > 0 ? duration : null,
    artworkUrl: cover,
    isrc: null,
  };
}

async function getFromEmbed(fetcher: Fetcher, id: string): Promise<TrackMeta | null> {
  const page = await ask(fetcher, `https://open.spotify.com/embed/track/${id}`, {
    label: "Spotify embed",
    read: { maxBytes: EMBED_LIMIT_BYTES },
    headers: { "Accept-Language": "en" },
  });
  if (page.kind === "missing") throw noSuchSong();
  if (page.kind !== "answered" || page.body === null) return null;
  return parseEmbedPage(page.body);
}

function noSuchSong(): PasteError {
  return new PasteError("not_found", "Spotify doesn't have a song at that link.");
}

async function getTrack(fetcher: Fetcher, id: string): Promise<TrackMeta> {
  const page = await ask(fetcher, `https://open.spotify.com/track/${id}`, {
    label: "Spotify",
    read: { until: "</head>", maxBytes: HEAD_LIMIT_BYTES },
    headers: { "Accept-Language": "en" },
  });
  if (page.kind === "missing") throw noSuchSong();
  if (page.kind === "answered") {
    const track = parseTrackPage(page.body);
    if (track !== null) return track;
  }
  // Any other failure of the page, a timeout and a network error included, is the embed page's turn.
  const fallback = await getFromEmbed(fetcher, id);
  if (fallback !== null) return fallback;
  throw musicServiceNotAnswering();
}
