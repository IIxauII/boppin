import type { SourceMusicAppLinks } from "../source-music-app-links";

const HOSTS = new Set(["audiomack.com", "www.audiomack.com"]);
const SLUG = /^[\w.-]+$/u;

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
    // Audiomack reads slugs in any case, so the lower case gives one song one key.
    if (pair !== null) return { kind: "track", id: pair.join("/").toLowerCase() };
    return segments.length === 1 || segments.some((segment) => segment === "album" || segment === "playlist")
      ? { kind: "other-page" }
      : { kind: "no-song" };
  },
  canonical: (id) => `https://audiomack.com/${id.replace("/", "/song/")}`,
};
