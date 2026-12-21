import { REFUSAL_CODES } from "@boppin/paste";
import { TEXTS, type Language } from "@boppin/texts/website";
import type { RefusalTexts } from "../rules/refusal-sentence";

const PASTE_INSTEAD_TEXTS = [
  "musicAppsOr",
  "pasteInsteadSongLink",
  "pasteInsteadSongLinkAn",
  "pasteInsteadSongLinkOrSong",
  "pasteInsteadSongLinkOrSongAn",
] as const;

const BLANKS = { isrc: "{isrc}", letters: "{letters}", musicApp: "{musicApp}", musicApps: "{musicApps}" };

export function refusalTexts(language: Language): RefusalTexts {
  const texts = TEXTS[language];
  return Object.fromEntries(
    [...REFUSAL_CODES, ...PASTE_INSTEAD_TEXTS].map((name) => {
      const text = texts[name];
      return [name, typeof text === "string" ? text : text(BLANKS)];
    }),
  );
}
