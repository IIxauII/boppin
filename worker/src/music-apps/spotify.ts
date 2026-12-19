import { anyCase, type TrackOf, spotifyLinks } from "@boppin/paste";
import { musicAppNotAnswering, noSongAt } from "../http/errors";
import { ask, metaContent } from "../http/http";
import { field, list } from "../lib/json";
import type { MusicAppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "../lib/types";

export function spotifyLook(fetcher: Fetcher): SpotifyLook {
  return {
    async source(track) {
      const meta = await getTrack(fetcher, track.id);
      const link: MusicAppLink = {
        musicApp: "spotify",
        trackId: track.id,
        url: spotifyLinks.canonical(track.id),
        match: "source",
      };
      return { meta, link };
    },
  };
}

export interface SpotifyLook {
  readonly source: (track: TrackOf<"spotify">) => Promise<{ readonly meta: TrackMeta; readonly link: MusicAppLink }>;
}

// The track page puts its Open Graph tags in the first ~10 kB of a ~280 kB document.
const HEAD_LIMIT_BYTES = 96 * 1024;

/** Only a non-browser user agent gets the `og:` and `music:` tags; a browser's gets the web player shell. */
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

// The embed page is about 10 kB, most of it one data script at the end of `<body>`.
const EMBED_LIMIT_BYTES = 64 * 1024;

const DATA_SCRIPT = anyCase(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/u);

function parseEmbedPage(html: string): TrackMeta | null {
  const block = DATA_SCRIPT.exec(html)?.[1];
  if (block === undefined) return null;
  let data: unknown;
  try {
    data = JSON.parse(block);
  } catch {
    return null;
  }
  const page = field(field(data, "props"), "pageProps");
  // For an ID no track has, the page still answers 200 and says 404 only in its data script.
  if (field(page, "status") === 404) throw noSongAt("spotify");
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
  if (page.kind === "missing") throw noSongAt("spotify");
  if (page.kind !== "answered" || page.body === null) return null;
  return parseEmbedPage(page.body);
}

async function getTrack(fetcher: Fetcher, id: string): Promise<TrackMeta> {
  const page = await ask(fetcher, `https://open.spotify.com/track/${id}`, {
    label: "Spotify",
    read: { until: "</head>", maxBytes: HEAD_LIMIT_BYTES },
    headers: { "Accept-Language": "en" },
  });
  if (page.kind === "missing") throw noSongAt("spotify");
  if (page.kind === "answered") {
    const track = parseTrackPage(page.body);
    if (track !== null) return track;
  }
  const fallback = await getFromEmbed(fetcher, id);
  if (fallback !== null) return fallback;
  throw musicAppNotAnswering();
}
