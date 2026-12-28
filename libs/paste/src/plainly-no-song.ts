import { linkUrl } from "./link-url";
import { SOURCE_MUSIC_APP_IDS, SOURCE_MUSIC_APP_LINKS } from "./source-music-app-links";
import { targetOnlyMusicApp } from "./target-only";

const ONE_LANGUAGES_FRONT_PAGE = /^(?:intl-)?[a-z]{2}(?:-[a-z]{2})?$/iu;

/** Whether `address` alone tells that a music app's page is no song's: an album, an artist, the front page, a search. */
export function plainlyNoSong(address: string): boolean {
  if (!URL.canParse(address)) return false;
  const { segments, ...link } = linkUrl(new URL(address));
  const [first] = segments;
  if (first === undefined || targetOnlyMusicApp(link.host) !== null) return true;
  const kinds = SOURCE_MUSIC_APP_IDS.map((id) => SOURCE_MUSIC_APP_LINKS[id].read({ ...link, segments })?.kind);
  if (!kinds.includes("no-song")) return kinds.includes("other-page");
  return segments.includes("search") || (segments.length === 1 && ONE_LANGUAGES_FRONT_PAGE.test(first));
}
