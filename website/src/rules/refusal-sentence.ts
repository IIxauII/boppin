import type { RefusalAnswer } from "@boppin/paste";

export type SentRefusal = RefusalAnswer["refusal"];

export type ReasonOfRefusal = Pick<SentRefusal, "code" | "values" | "pasteInstead">;

type PasteInstead = NonNullable<SentRefusal["pasteInstead"]>;

/** Each text by its name in libs/texts, with a `{name}` for each value it takes. */
export type RefusalTexts = Readonly<Record<string, string>>;

const PASTE_INSTEAD: RefusalTexts = {
  songLink: "pasteInsteadSongLink",
  songLinkOrSong: "pasteInsteadSongLinkOrSong",
};

function own(record: Readonly<Record<string, string>>, key: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

function filled(text: string | undefined, values: Readonly<Record<string, string>>): string | null {
  let whole = text !== undefined;
  // oxlint-disable-next-line unicorn/prefer-string-replace-all -- Safari 12.1 has no replaceAll.
  const said = text?.replace(/\{(\w+)\}/gu, (_, name: string) => {
    const value = own(values, name);
    if (value === undefined) whole = false;
    return value ?? "";
  });
  return whole ? (said ?? null) : null;
}

function pasteInsteadHint(texts: RefusalTexts, { kind, musicApps }: PasteInstead): string | null {
  const names = musicApps.map(({ name }) => name);
  const last = names.pop();
  const text = own(PASTE_INSTEAD, kind);
  if (last === undefined || text === undefined) return null;
  const list =
    names.length === 0 ? last : filled(own(texts, "musicAppsOr"), { musicApps: names.join(", "), musicApp: last });
  if (list === null) return null;
  return filled(own(texts, /^[AEIOU]/u.test(list) ? `${text}An` : text), { musicApps: list });
}

export function refusalSentence(texts: RefusalTexts, { code, values, pasteInstead }: ReasonOfRefusal): string {
  const reason = filled(own(texts, code), values);
  if (reason === null) return own(texts, "noSuchEndpoint") ?? "";
  const hint = pasteInstead === null ? null : pasteInsteadHint(texts, pasteInstead);
  return hint === null ? reason : `${reason} ${hint}`;
}
