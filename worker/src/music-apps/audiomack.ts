/**
 * How boppin reaches Audiomack: its keyless oEmbed, for pasted songs only. It gives no length and
 * no ISRC, so a paste is matched on title, artist and album (#87, #103). No Data API key and no
 * direct finder: Audiomack's terms and limits for one are unpublished.
 */
import { linkIn, type TrackOf, audiomackLinks } from "@boppin/paste";
import { noSongAt } from "../lib/errors";
import { ask } from "../lib/http";
import { field, text } from "../lib/json";
import type { MusicAppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "../types";
import { onMusicAppHost } from "@boppin/catalog";

export function audiomackLook(fetcher: Fetcher): AudiomackLook {
  return {
    async source(track) {
      const url = `https://creators.audiomack.com/oembed?format=json&url=${encodeURIComponent(track.canonical)}`;
      const answer = await ask(fetcher, url, { label: "Audiomack", read: "json" });
      if (answer.kind === "missing") throw noSongAt("audiomack");
      if (answer.kind !== "answered") throw answer.error;
      const title = text(field(answer.body, "title"));
      if (title === null) throw new Error("Audiomack's oEmbed answered without a title");
      const meta: TrackMeta = {
        title,
        artist: text(field(answer.body, "author_name")) ?? "",
        album: text(field(answer.body, "album")),
        durationMs: null,
        artworkUrl: text(field(answer.body, "thumbnail_url")),
        isrc: null,
        noLength: true,
      };
      const id = songId(field(answer.body, "url")) ?? track.id;
      return { meta, link: { musicApp: "audiomack", trackId: id, url: audiomackLinks.canonical(id), match: "source" } };
    },
  };
}

export interface AudiomackLook {
  readonly source: (track: TrackOf<"audiomack">) => Promise<{ readonly meta: TrackMeta; readonly link: MusicAppLink }>;
}

/** The answer's own link, when it is an Audiomack song: a pasted alias slug leads to it. */
function songId(url: unknown): string | null {
  if (typeof url !== "string" || !onMusicAppHost({ musicApp: "audiomack", url })) return null;
  const link = linkIn(url);
  const read = link === null ? null : audiomackLinks.read(link);
  return read?.kind === "track" ? read.id : null;
}
