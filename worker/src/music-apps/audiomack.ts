import { linkIn, type TrackOf, audiomackLinks } from "@boppin/paste";
import { noSongAt } from "../http/errors";
import { ask } from "../http/http";
import { field, text } from "../lib/json";
import type { MusicAppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "../lib/types";
import { onMusicAppHost } from "@boppin/catalog";

/** Pasted songs only: a finder would need the Data API, and Audiomack publishes no terms or limits for it. */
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

/** A pasted alias slug is answered with the song's own link. */
function songId(url: unknown): string | null {
  if (typeof url !== "string" || !onMusicAppHost({ musicApp: "audiomack", url })) return null;
  const link = linkIn(url);
  const read = link === null ? null : audiomackLinks.read(link);
  return read?.kind === "track" ? read.id : null;
}
