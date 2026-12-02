import { musicAppName } from "@boppin/catalog";
import type { PasteError } from "./refusals";
import type { SourceMusicAppId } from "./source-music-app-links";

/** `music apps` in the order the link facts table has them (`src/source-music-app-links.ts`): "Spotify, Apple Music or Deezer". */
export function sourceMusicAppNames(musicApps: readonly { id: SourceMusicAppId }[]): string {
  const names = musicApps.map((musicApp) => musicAppName(musicApp.id));
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} or ${names.at(-1)!}`;
}

/** The error's message for the person who pasted, then what to paste instead, naming `music apps`, the switched-on source music apps. */
export function withPasteInstead(error: PasteError, musicApps: readonly { id: SourceMusicAppId }[]): string {
  if (error.pasteInstead === null) return error.message;
  const named = sourceMusicAppNames(musicApps);
  const article = /^[AEIOU]/.test(named) ? "an" : "a";
  return `${error.message} Paste ${article} ${named} song link${error.pasteInstead === "song-link-or-song" ? ", or type a song" : ""}.`;
}
