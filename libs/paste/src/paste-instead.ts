import { musicAppName } from "@boppin/catalog";
import type { SourceMusicAppId } from "./source-music-app-links";

/** `musicApps` in the order the link facts table has them (`src/source-music-app-links.ts`): "Spotify, Apple Music or Deezer". */
export function sourceMusicAppNames(musicApps: readonly { id: SourceMusicAppId }[]): string {
  const names = musicApps.map((musicApp) => musicAppName(musicApp.id));
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} or ${names.at(-1)!}`;
}
