/** English first: the language boppin is written in, and every build's fallback. */
export const LANGUAGES = ["en", "de"] as const;

export type Language = (typeof LANGUAGES)[number];

export interface Text {
  readonly key: string;
  readonly builds: readonly string[];
  readonly refusal: boolean;
  /** The names of its values, sorted. */
  readonly values: readonly string[];
  readonly text: Readonly<Record<Language, string>>;
}

/** Each file's content, by its path. */
export type Files = Record<string, string>;

export const WRITTEN_BY =
  "Written by libs/texts/generate.ts from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.";

export const VALUE = /\{([A-Za-z][A-Za-z0-9]*)\}/gu;

export function valuesIn(text: string): string[] {
  return [...new Set(text.split(VALUE).filter((_, index) => index % 2 === 1))].toSorted(byCodeUnit);
}

export function perLanguage<T>(value: (language: Language) => T): Record<Language, T> {
  return { en: value("en"), de: value("de") };
}

/** The order `sort()` gives strings. */
export function byCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
