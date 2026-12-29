import { anyCase } from "../any-case";
import type { SourceMusicAppLinks } from "../source-music-app-links";

const HOSTS = new Set(["open.spotify.com", "play.spotify.com"]);
const SHORT_HOSTS = new Set(["spotify.link", "spotify.app.link"]);
const OTHER_PAGES = new Set(["album", "playlist", "artist", "episode", "show", "user", "audiobook"]);
const LANGUAGE_SEGMENT = anyCase(/^intl-[A-Za-z-]+$/u);
const TRACK_ID = /^[0-9A-Za-z]{22}$/u;
const SPOTIFY_URI = anyCase(/^spotify:([A-Za-z]+):(.*)$/u);

function stripLeadingPrefixes(segments: readonly string[]): readonly string[] {
  let index = 0;
  let seenLanguage = false;
  let seenEmbed = false;
  while (index < segments.length) {
    const segment = segments[index];
    if (segment === undefined) break;
    if (!seenLanguage && LANGUAGE_SEGMENT.test(segment)) {
      seenLanguage = true;
      index += 1;
    } else if (!seenEmbed && segment === "embed") {
      seenEmbed = true;
      index += 1;
    } else {
      break;
    }
  }
  return index === 0 ? segments : segments.slice(index);
}

export const spotifyLinks: SourceMusicAppLinks = {
  read({ host, segments }) {
    if (SHORT_HOSTS.has(host))
      return segments.length > 0
        ? { kind: "short", url: `https://${host}/${segments.join("/")}` }
        : { kind: "no-path" };
    if (!HOSTS.has(host)) return null;
    const rest = stripLeadingPrefixes(segments);
    const [type, id] = rest;
    if (rest.length === 2 && type === "track" && id !== undefined && TRACK_ID.test(id)) return { kind: "track", id };
    return type !== undefined && OTHER_PAGES.has(type) ? { kind: "other-page" } : { kind: "no-song" };
  },
  readUri(text) {
    const match = SPOTIFY_URI.exec(text);
    if (match === null) return null;
    const [, rawType, id] = match;
    const type = rawType?.toLowerCase();
    if (type === "track") return id !== undefined && TRACK_ID.test(id) ? { kind: "track", id } : { kind: "no-song" };
    return type !== undefined && OTHER_PAGES.has(type) ? { kind: "other-page" } : { kind: "no-song" };
  },
  canonical: (id) => `https://open.spotify.com/track/${id}`,
  shortLinks: {
    hops: /^(spotify\.link|spotify\.app\.link|open\.spotify\.com)$/u,
    page: {
      hosts: /^(spotify\.link|spotify\.app\.link)$/u,
      trackUrl: anyCase(/https:\/\/open\.spotify\.com\/(?:intl-[A-Za-z-]+\/)?track\/[0-9A-Za-z]{22}(?![0-9A-Za-z])/u),
    },
  },
};
