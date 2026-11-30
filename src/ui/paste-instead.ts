import type { PasteError } from "../lib/errors";
import { appName } from "../apps/catalog";
import type { SourceApp } from "../source-apps";

/** `apps` in the order the source app entries table has them: "Spotify, Apple Music or Deezer". */
export function sourceAppNames(apps: readonly SourceApp[]): string {
  const names = apps.map((app) => appName(app.id));
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} or ${names.at(-1)!}`;
}

/** The error's message for the visitor, then what to paste instead, naming `apps`, the switched-on source apps. */
export function withPasteInstead(error: PasteError, apps: readonly SourceApp[]): string {
  if (error.pasteInstead === null) return error.message;
  const named = sourceAppNames(apps);
  const article = /^[AEIOU]/.test(named) ? "an" : "a";
  return `${error.message} Paste ${article} ${named} song link${error.pasteInstead === "song-link-or-song" ? ", or type a song" : ""}.`;
}
