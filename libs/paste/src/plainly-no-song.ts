import { linkUrl } from "./link-url";
import { SOURCE_MUSIC_APP_IDS, SOURCE_MUSIC_APP_LINKS } from "./source-music-app-links";
import { targetOnlyMusicApp } from "./target-only";

/** Whether `address` alone tells that a music app's page is no song's: an album, a playlist, an artist. */
export function plainlyNoSong(address: string): boolean {
  const link = linkUrl(new URL(address));
  return (
    link.segments.length === 0 ||
    targetOnlyMusicApp(link.host) !== null ||
    SOURCE_MUSIC_APP_IDS.some((musicApp) => SOURCE_MUSIC_APP_LINKS[musicApp].read(link)?.kind === "other-page")
  );
}
