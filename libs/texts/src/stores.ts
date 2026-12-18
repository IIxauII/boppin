import { join } from "node:path";
import { known, own } from "./records.ts";
import { type Files, type Language, LANGUAGES, type Text, valuesIn } from "./text.ts";

export interface Store {
  readonly name: string;
  /** By the text a field is written from. */
  readonly fields: Readonly<
    Record<string, { readonly file: string; readonly limit?: number; readonly inBytes?: boolean }>
  >;
}

/**
 * Each store's listing, as fastlane reads it: one file per field and language, named by the field
 * (deliver for the App Store, supply for Google Play). A field names the text it is written from,
 * which may serve both stores, and the store's limit for it.
 */
export const STORES = {
  appStore: {
    name: "the App Store",
    fields: {
      appStoreName: { file: "name", limit: 30 },
      appStoreSubtitle: { file: "subtitle", limit: 30 },
      appStorePromotionalText: { file: "promotional_text", limit: 170 },
      storeDescription: { file: "description", limit: 4000 },
      storeReleaseNote: { file: "release_notes", limit: 4000 },
      appStoreKeywords: { file: "keywords", limit: 100, inBytes: true },
      privacyUrl: { file: "privacy_url" },
      supportUrl: { file: "support_url" },
    },
  },
  googlePlay: {
    name: "Google Play",
    fields: {
      googlePlayName: { file: "title", limit: 30 },
      googlePlayShortDescription: { file: "short_description", limit: 80 },
      storeDescription: { file: "full_description", limit: 4000 },
      // supply sends default.txt as the change notes of any version code with no file of its own.
      storeReleaseNote: { file: "changelogs/default", limit: 500 },
    },
  },
} satisfies Record<string, Store>;

/** App Store Connect and Google Play name the languages alike. */
const STORE_LANGUAGES: Record<Language, string> = { en: "en-US", de: "de-DE" };

/** A store shows a text as it is, so a value would show as `{name}`; and each field has its limit. */
export function storeProblems(store: Store, key: string, text: string, language: Language): string[] {
  const field = own(store.fields, key);
  if (field === undefined) {
    return [
      `no field of ${store.name}'s listing, named in ${language}.json: those are ${Object.keys(store.fields).join(", ")}`,
    ];
  }
  const problems: string[] = [];
  if (valuesIn(text).length > 0) problems.push(`a value in ${language}.json, which ${store.name} would show as it is`);
  const { file, limit, inBytes = false } = field;
  const length = inBytes ? new TextEncoder().encode(text).length : Array.from(text).length;
  if (limit !== undefined && length > limit)
    problems.push(
      `${length} ${inBytes ? "bytes" : "characters"} in ${language}.json, over ${store.name}'s ${limit} for ${file}`,
    );
  return problems;
}

/** fastlane's `<language>/<field>.txt` for each field with a text, with no newline after it: supply sends a file as it is. */
export function metadata(store: Store, texts: readonly Text[], folder: string): Files {
  return Object.fromEntries(
    texts.flatMap(({ key, text }) =>
      LANGUAGES.map((language) => [fieldFile(folder, language, known(store.fields, key).file), text[language]]),
    ),
  );
}

export function fieldFile(folder: string, language: Language, file: string): string {
  return join(folder, STORE_LANGUAGES[language], `${file}.txt`);
}
