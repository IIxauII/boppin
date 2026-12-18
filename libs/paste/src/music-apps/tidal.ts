import type { SourceMusicAppLinks } from "../source-music-app-links";

const HOSTS = new Set(["tidal.com", "www.tidal.com", "listen.tidal.com"]);
const OTHER_PAGES = new Set(["album", "playlist", "artist", "mix", "video"]);

/** `segments` without `/browse`. The web player opens a song inside its album: `/album/<n>/track/<id>`. */
function trackId(segments: readonly string[]): string | null {
  let rest = segments;
  if (rest[0] === "album" && rest[2] === "track") rest = rest.slice(2);
  if (rest.at(-1) === "u") rest = rest.slice(0, -1);
  const [type, id, ...more] = rest;
  return type === "track" && id !== undefined && /^\d+$/u.test(id) && more.length === 0 ? id : null;
}

/** No short links: Tidal's wait until a real one has been seen. */
export const tidalLinks: SourceMusicAppLinks = {
  read({ host, segments }) {
    const known = HOSTS.has(host);
    if (!known && !host.endsWith(".tidal.com")) return null;
    const rest = segments[0] === "browse" ? segments.slice(1) : segments;
    const id = known ? trackId(rest) : null;
    if (id !== null) return { kind: "track", id };
    return known && rest[0] !== undefined && OTHER_PAGES.has(rest[0]) ? { kind: "other-page" } : { kind: "no-song" };
  },
  canonical: (id) => `https://tidal.com/track/${id}`,
};
