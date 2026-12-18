import type { SourceMusicAppLinks } from "../source-music-app-links";

const HOSTS = new Set(["audiomack.com", "www.audiomack.com"]);
const SLUG = /^[\w.-]+$/u;

/**
 * A song's artist and slug, from its link (`/<artist>/song/<slug>`), the older form
 * (`/song/<artist>/<slug>`) or the player's (`/embed/song/<artist>/<slug>`). The slug may be an
 * alias: Audiomack's oEmbed answers with the song's own link.
 */
function song(segments: readonly string[]): [string, string] | null {
  const [first, second, third, ...more] = segments[0] === "embed" ? segments.slice(1) : segments;
  if (first === undefined || second === undefined || third === undefined || more.length > 0) return null;
  const pair: [string, string] | null = second === "song" ? [first, third] : first === "song" ? [second, third] : null;
  return pair !== null && pair.every((part) => SLUG.test(part)) ? pair : null;
}

export const audiomackLinks: SourceMusicAppLinks = {
  read({ host, segments }) {
    if (!HOSTS.has(host)) return null;
    const pair = song(segments);
    // Audiomack reads slugs in any case, so one song has one pasted-link key.
    if (pair !== null) return { kind: "track", id: pair.join("/").toLowerCase() };
    // An artist's page is `/<artist>`.
    return segments.length === 1 || segments.some((segment) => segment === "album" || segment === "playlist")
      ? { kind: "other-page" }
      : { kind: "no-song" };
  },
  /** `id` is `<artist>/<slug>`. */
  canonical: (id) => `https://audiomack.com/${id.replace("/", "/song/")}`,
};
