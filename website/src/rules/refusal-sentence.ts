import type { RefusalAnswer } from "@boppin/paste";

export type SentRefusal = RefusalAnswer["refusal"];

type PasteInstead = NonNullable<SentRefusal["pasteInstead"]>;

/** Each text by its name in libs/texts, with a `{name}` for each value it takes. */
export type RefusalTexts = Readonly<Record<string, string>>;

const PASTE_INSTEAD: RefusalTexts = {
  songLink: "pasteInsteadSongLink",
  songLinkOrSong: "pasteInsteadSongLinkOrSong",
};

/** Null when the text is unknown or needs a value that isn't there. */
function filled(text: string | undefined, values: Readonly<Record<string, string>>): string | null {
  let whole = text !== undefined;
  // oxlint-disable-next-line unicorn/prefer-string-replace-all -- Safari 12.1 has no replaceAll.
  const said = text?.replace(/\{(\w+)\}/gu, (_, name: string) => {
    const value = values[name];
    if (value === undefined) whole = false;
    return value ?? "";
  });
  return whole ? (said ?? null) : null;
}

function pasteInsteadHint(texts: RefusalTexts, { kind, musicApps }: PasteInstead): string | null {
  const names = musicApps.map(({ name }) => name);
  const last = names.pop();
  const text = PASTE_INSTEAD[kind];
  if (last === undefined || text === undefined) return null;
  const list =
    names.length === 0 ? last : filled(texts["musicAppsOr"], { musicApps: names.join(", "), musicApp: last });
  if (list === null) return null;
  return filled(texts[/^[AEIOU]/u.test(list) ? `${text}An` : text], { musicApps: list });
}

export function refusalSentence(
  texts: RefusalTexts,
  { code, values, pasteInstead }: Pick<SentRefusal, "code" | "values" | "pasteInstead">,
): string {
  const reason = filled(texts[code], values);
  if (reason === null) return texts["noSuchEndpoint"] ?? "";
  const hint = pasteInstead === null ? null : pasteInsteadHint(texts, pasteInstead);
  return hint === null ? reason : `${reason} ${hint}`;
}
