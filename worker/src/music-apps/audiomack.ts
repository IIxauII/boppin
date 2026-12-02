/**
 * How boppin reaches Audiomack: its keyless oEmbed, for pasted songs only. It gives no length and
 * no ISRC, so a paste is matched on title, artist and album (#87, #103). No Data API key and no
 * direct finder: Audiomack's terms and limits for one are unpublished.
 */
import { PasteError, linkIn, type TrackOf, audiomackLinks } from "@boppin/paste";
import { ask } from "../lib/http";
import type { MusicAppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "../types";
import { onMusicAppHost } from "@boppin/catalog";

export function audiomackLook(fetcher: Fetcher): AudiomackLook {
  return {
    async source(track) {
      const url = `https://creators.audiomack.com/oembed?format=json&url=${encodeURIComponent(track.canonical)}`;
      const answer = await ask(fetcher, url, { label: "Audiomack", read: "json" });
      if (answer.kind === "missing") throw new PasteError("not_found", "Audiomack doesn't have a song at that link.");
      if (answer.kind !== "answered") throw answer.error;
      const body = answer.body as OEmbed;
      if (typeof body.title !== "string" || body.title.length === 0) throw new Error("Audiomack's oEmbed answered without a title");
      const meta: TrackMeta = {
        title: body.title,
        artist: text(body.author_name) ?? "",
        album: text(body.album),
        durationMs: null,
        artworkUrl: text(body.thumbnail_url),
        isrc: null,
        noLength: true,
      };
      const id = songId(body.url) ?? track.id;
      return { meta, link: { musicApp: "audiomack", trackId: id, url: audiomackLinks.canonical(id), match: "source" } };
    },
  };
}

export interface AudiomackLook {
  source(track: TrackOf<"audiomack">): Promise<{ meta: TrackMeta; link: MusicAppLink }>;
}

interface OEmbed {
  title?: unknown;
  author_name?: unknown;
  album?: unknown;
  thumbnail_url?: unknown;
  url?: unknown;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** The answer's own link, when it is an Audiomack song: a pasted alias slug leads to it. */
function songId(url: unknown): string | null {
  if (typeof url !== "string" || !onMusicAppHost({ musicApp: "audiomack", url })) return null;
  const link = linkIn(url);
  const read = link === null ? null : audiomackLinks.read(link);
  return read?.kind === "track" ? read.id : null;
}
