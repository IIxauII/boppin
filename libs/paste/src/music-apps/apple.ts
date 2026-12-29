import type { SourceMusicAppLinks } from "../source-music-app-links";

const HOSTS = new Set(["music.apple.com", "geo.music.apple.com", "embed.music.apple.com", "itunes.apple.com"]);
const SHORT_HOSTS = new Set(["apple.co", "www.apple.co"]);
const OTHER_PAGES = new Set(["playlist", "artist", "station", "music-video"]);
const APPLE_ID = /^(?:id)?(\d{1,20})$/u;
const TRACK_PARAM = /^\d{1,20}(?=\?|$)/u;

export const appleLinks: SourceMusicAppLinks = {
  read({ host, segments, url }) {
    // www.apple.co answers as apple.co does, so both get one key.
    if (SHORT_HOSTS.has(host))
      return segments.length > 0
        ? { kind: "short", url: `https://apple.co/${segments.join("/")}` }
        : { kind: "no-path" };
    if (!HOSTS.has(host)) return null;
    const [first = ""] = segments;
    const storefront = /^[A-Za-z]{2}$/u.test(first) ? first.toLowerCase() : null;
    const rest = storefront === null ? segments : segments.slice(1);
    const type = rest[0];
    const last = rest.at(-1);
    const lastId =
      (rest.length === 2 || rest.length === 3) && last !== undefined ? APPLE_ID.exec(last)?.[1] : undefined;
    if (type === "album" && lastId !== undefined) {
      // Apple's own apple.co redirects can start their tracking with a second "?": "?i=123?app=music".
      const track = TRACK_PARAM.exec(url.searchParams.get("i") ?? "")?.[0];
      return track === undefined ? { kind: "other-page" } : { kind: "track", id: track, storefront };
    }
    if (type === "song" && lastId !== undefined) return { kind: "track", id: lastId, storefront };
    return type !== undefined && OTHER_PAGES.has(type) ? { kind: "other-page" } : { kind: "no-song" };
  },
  canonical: (id) => `https://music.apple.com/song/${id}`,
  // Empty, not left out: apple.co's one redirect has to land on the song itself.
  shortLinks: {},
};
