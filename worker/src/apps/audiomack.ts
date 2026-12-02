/**
 * How boppin reaches Audiomack: its keyless oEmbed, for pasted songs only. It gives no length and
 * no ISRC, so a paste is matched on title, artist and album (#87, #103). No Data API key and no
 * direct finder: Audiomack's terms and limits for one are unpublished.
 */
import { PasteError } from "../lib/errors";
import { ask } from "../lib/http";
import { linkIn } from "../lib/link-url";
import type { SourceAppLinks, TrackOf } from "../source-apps";
import type { AppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "../types";
import { onAppHost } from "@boppin/catalog";

const HOSTS = new Set(["audiomack.com", "www.audiomack.com"]);
const SLUG = /^[\w.-]+$/;

/**
 * A song's artist and slug, from its link (`/<artist>/song/<slug>`), the older form
 * (`/song/<artist>/<slug>`) or the player's (`/embed/song/<artist>/<slug>`). The slug may be an
 * alias: Audiomack's oEmbed answers with the song's own link.
 */
function song(segments: readonly string[]): [string, string] | null {
  const rest = segments[0] === "embed" ? segments.slice(1) : segments;
  if (rest.length !== 3) return null;
  const [first, second, third] = rest as [string, string, string];
  const pair: [string, string] | null = second === "song" ? [first, third] : first === "song" ? [second, third] : null;
  return pair !== null && pair.every((part) => SLUG.test(part)) ? pair : null;
}

export const audiomackLinks: SourceAppLinks = {
  read({ host, segments }) {
    if (!HOSTS.has(host)) return null;
    const pair = song(segments);
    // Audiomack reads slugs in any case, so one song has one pasted-link key.
    if (pair !== null) return { kind: "track", id: pair.join("/").toLowerCase() };
    // An artist's page is `/<artist>`.
    return segments.length === 1 || segments.some((segment) => segment === "album" || segment === "playlist") ? { kind: "other-page" } : { kind: "no-song" };
  },
  /** `id` is `<artist>/<slug>`. */
  canonical: (id) => `https://audiomack.com/${id.replace("/", "/song/")}`,
};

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
      return { meta, link: { provider: "audiomack", providerId: id, url: audiomackLinks.canonical(id), match: "source" } };
    },
  };
}

export interface AudiomackLook {
  source(track: TrackOf<"audiomack">): Promise<{ meta: TrackMeta; link: AppLink }>;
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
  if (typeof url !== "string" || !onAppHost({ provider: "audiomack", url })) return null;
  const link = linkIn(url);
  const read = link === null ? null : audiomackLinks.read(link);
  return read?.kind === "track" ? read.id : null;
}
