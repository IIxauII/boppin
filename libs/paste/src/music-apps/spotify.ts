import { anyCase } from "../any-case";
import type { SourceMusicAppLinks } from "../source-music-app-links";

const HOSTS = new Set(["open.spotify.com", "play.spotify.com"]);
const SHORT_HOSTS = new Set(["spotify.link", "spotify.app.link"]);
const OTHER_PAGES = new Set(["album", "playlist", "artist", "episode", "show", "user", "audiobook"]);
const LANGUAGE_SEGMENT = anyCase(/^intl-[A-Za-z-]+$/u);

export const spotifyLinks: SourceMusicAppLinks = {
  read({ host, segments }) {
    if (SHORT_HOSTS.has(host))
      return segments.length > 0
        ? { kind: "short", url: `https://${host}/${segments.join("/")}` }
        : { kind: "no-path" };
    if (!HOSTS.has(host)) return null;
    const rest = segments.filter(
      (segment, index) => !(index < 2 && (LANGUAGE_SEGMENT.test(segment) || segment === "embed")),
    );
    const [type, id] = rest;
    if (type === "track" && id !== undefined && /^[0-9A-Za-z]{22}$/u.test(id)) return { kind: "track", id };
    return type !== undefined && OTHER_PAGES.has(type) ? { kind: "other-page" } : { kind: "no-song" };
  },
  readUri(text) {
    const id = /^spotify:track:([0-9A-Za-z]{22})$/u.exec(text)?.[1];
    if (id !== undefined) return { kind: "track", id };
    return /^spotify:[a-z]+:/u.test(text) ? { kind: "other-page" } : null;
  },
  canonical: (id) => `https://open.spotify.com/track/${id}`,
  // Its short links stay on its own hosts.
  shortLinks: {
    hops: /^(spotify\.link|spotify\.app\.link|open\.spotify\.com)$/u,
    page: {
      hosts: /^(spotify\.link|spotify\.app\.link)$/u,
      trackUrl: /https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/[0-9A-Za-z]{22}/u,
    },
  },
};
