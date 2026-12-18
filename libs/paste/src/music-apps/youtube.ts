import type { LinkUrl } from "../link-url";
import type { SourceMusicAppLinks } from "../source-music-app-links";

const WATCH_HOSTS = new Set(["music.youtube.com", "youtube.com", "www.youtube.com", "m.youtube.com"]);
const OTHER_PAGES = new Set(["playlist", "browse", "channel"]);
export const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/u;

function videoIdIn({ host, segments, url }: LinkUrl): string | null {
  if (host === "youtu.be") return segments.length === 1 ? (segments[0] ?? null) : null;
  return WATCH_HOSTS.has(host) && segments.join("/") === "watch" ? url.searchParams.get("v") : null;
}

/** youtu.be carries the video's ID, so it needs no hop: it is no short link. */
export const youTubeLinks: SourceMusicAppLinks = {
  read(link) {
    const { host, segments } = link;
    if (host !== "youtu.be" && host !== "youtube.com" && !host.endsWith(".youtube.com")) return null;
    const id = videoIdIn(link);
    if (id !== null && VIDEO_ID.test(id)) return { kind: "track", id };
    return host !== "youtu.be" && (segments[0]?.startsWith("@") === true || OTHER_PAGES.has(segments[0] ?? ""))
      ? { kind: "other-page" }
      : { kind: "no-song" };
  },
  /** The Catalog's music app is YouTube Music, so a youtube.com or youtu.be paste is keyed and linked as its link. */
  canonical: (id) => `https://music.youtube.com/watch?v=${id}`,
};
