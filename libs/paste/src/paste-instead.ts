import { musicAppName } from "@boppin/catalog";
import type { SourceMusicAppId } from "./source-music-app-links";

/** `musicApps` in the order the link facts table has them (`src/source-music-app-links.ts`): "Spotify, Apple Music or Deezer". */
export function sourceMusicAppNames(musicApps: readonly { readonly id: SourceMusicAppId }[]): string {
  const names = musicApps.map((musicApp) => musicAppName(musicApp.id));
  const last = names.pop() ?? "";
  return names.length === 0 ? last : `${names.join(", ")} or ${last}`;
}
