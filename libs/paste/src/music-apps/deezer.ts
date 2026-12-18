import type { SourceMusicAppLinks } from "../source-music-app-links";

const HOSTS = new Set(["deezer.com", "www.deezer.com"]);
const SHORT_HOSTS = new Set(["deezer.page.link", "dzr.page.link", "link.deezer.com"]);
const OTHER_PAGES = new Set(["album", "playlist", "artist", "show", "episode"]);

export const deezerLinks: SourceMusicAppLinks = {
  read({ host, segments }) {
    if (SHORT_HOSTS.has(host))
      return segments.length > 0
        ? { kind: "short", url: `https://${host}/${segments.join("/")}` }
        : { kind: "no-path" };
    if (!HOSTS.has(host)) return null;
    // Optional language prefix: /de/track/…
    const rest = segments[0] !== undefined && /^[A-Za-z]{2}$/u.test(segments[0]) ? segments.slice(1) : segments;
    const [type, id] = rest;
    if (type === "track" && id !== undefined && /^\d+$/u.test(id)) return { kind: "track", id };
    return type !== undefined && OTHER_PAGES.has(type) ? { kind: "other-page" } : { kind: "no-song" };
  },
  canonical: (id) => `https://www.deezer.com/track/${id}`,
  // Its short links stay on its own hosts.
  shortLinks: {
    hops: /^(deezer\.page\.link|dzr\.page\.link|link\.deezer\.com|(www\.)?deezer\.com)$/u,
    page: {
      hosts: /^(deezer\.page\.link|dzr\.page\.link|link\.deezer\.com)$/u,
      trackUrl: /https:\/\/(?:www\.)?deezer\.com\/(?:[a-z]{2}\/)?track\/\d+/u,
    },
  },
};
