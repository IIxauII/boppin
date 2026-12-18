import type { LinkUrl } from "../link-url";
import type { SourceMusicAppLinks } from "../source-music-app-links";

const HOSTS = new Set(["y.qq.com", "i.y.qq.com"]);
const OTHER_PAGES = new Set(["albumDetail", "singer", "playlist", "mv"]);

/** A song's `mid`, not its numeric `songid`: the detail call takes the mid. */
export function isQqMusicMid(value: string): boolean {
  return /^[0-9A-Za-z]{14}$/u.test(value);
}

function midIn({ host, segments, url }: LinkUrl): string | null {
  if (host === "i.y.qq.com") return segments.join("/") === "v8/playsong.html" ? url.searchParams.get("songmid") : null;
  const [prefix, site, type, mid] = segments;
  return prefix === "n" && (site === "ryqq_v2" || site === "ryqq") && type === "songDetail" ? (mid ?? null) : null;
}

/** QQ Music's share links aren't taken as short links. */
export const qqMusicLinks: SourceMusicAppLinks = {
  read(link) {
    if (!HOSTS.has(link.host)) return null;
    const mid = midIn(link);
    if (mid !== null && isQqMusicMid(mid)) return { kind: "track", id: mid };
    const { segments } = link;
    return segments[0] === "n" && segments[2] !== undefined && OTHER_PAGES.has(segments[2])
      ? { kind: "other-page" }
      : { kind: "no-song" };
  },
  canonical: (mid) => `https://y.qq.com/n/ryqq_v2/songDetail/${mid}`,
};
