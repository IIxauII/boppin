import { musicAppName } from "@boppin/catalog";
import type { PasteInstead, Refusal, SourceMusicAppId } from "@boppin/paste";
import { TEXTS, type Language, type Texts } from "@boppin/texts/worker";

/** The Refusal's text in `language`, then what to paste instead, naming `sourceMusicApps`: the switched-on ones. */
export function refusalText(
  refusal: Refusal,
  language: Language,
  sourceMusicApps: readonly { id: SourceMusicAppId }[],
): string {
  const texts = TEXTS[language];
  // A Refusal's values are typed by its code's text (`RefusalValues`), so they fit whichever text this is.
  const text = texts[refusal.code] as string | ((values: Readonly<Record<string, string>>) => string);
  const said = typeof text === "string" ? text : text(refusal.values);
  return refusal.pasteInstead === null
    ? said
    : `${said} ${pasteInsteadText(texts, refusal.pasteInstead, sourceMusicApps)}`;
}

function pasteInsteadText(
  texts: Texts,
  pasteInstead: PasteInstead,
  sourceMusicApps: readonly { id: SourceMusicAppId }[],
): string {
  const names = sourceMusicApps.map((musicApp) => musicAppName(musicApp.id));
  const musicApps =
    names.length < 2
      ? names.join("")
      : texts.musicAppsOr({ musicApps: names.slice(0, -1).join(", "), musicApp: names.at(-1)! });
  // English's "an Apple Music song link": each has a text for either article, the same text in German.
  const an = /^[AEIOU]/u.test(musicApps);
  const text =
    pasteInstead === "songLink"
      ? an
        ? texts.pasteInsteadSongLinkAn
        : texts.pasteInsteadSongLink
      : an
        ? texts.pasteInsteadSongLinkOrSongAn
        : texts.pasteInsteadSongLinkOrSong;
  return text({ musicApps });
}
