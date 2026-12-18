import type { SourceMusicAppLinks } from "../source-music-app-links";

const HOSTS = new Set(["music.apple.com", "geo.music.apple.com", "embed.music.apple.com", "itunes.apple.com"]);
const SHORT_HOSTS = new Set(["apple.co", "www.apple.co"]);
const OTHER_PAGES = new Set(["playlist", "artist", "station", "music-video"]);

export const appleLinks: SourceMusicAppLinks = {
  read({ host, segments, url }) {
    // www.apple.co answers as apple.co does, so both are one pasted link.
    if (SHORT_HOSTS.has(host))
      return segments.length >= 1
        ? { kind: "short", url: `https://apple.co/${segments.join("/")}` }
        : { kind: "no-path" };
    if (!HOSTS.has(host)) return null;
    const hasStorefront = segments[0] !== undefined && /^[a-z]{2}$/i.test(segments[0]);
    const storefront = hasStorefront ? (segments[0] as string).toLowerCase() : null;
    const rest = hasStorefront ? segments.slice(1) : segments;
    const type = rest[0];
    const last = rest[rest.length - 1];
    if (type === "album") {
      // Apple's own apple.co redirects can start their tracking with a second "?": "?i=123?app=music".
      const track = /^\d+(?=\?|$)/.exec(url.searchParams.get("i") ?? "")?.[0];
      return track !== undefined ? { kind: "track", id: track, storefront } : { kind: "other-page" };
    }
    if (type === "song" && last !== undefined && rest.length >= 2) {
      const id = /^(?:id)?(\d+)$/.exec(last)?.[1];
      if (id !== undefined) return { kind: "track", id, storefront };
    }
    return type !== undefined && OTHER_PAGES.has(type) ? { kind: "other-page" } : { kind: "no-song" };
  },
  canonical: (id) => `https://music.apple.com/song/${id}`,
  // apple.co has no host to hop to and no page to read: its one redirect has to land on the song itself.
  shortLinks: {},
};
