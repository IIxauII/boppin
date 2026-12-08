// Written by libs/texts/generate.mjs from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.

export type Language = "en" | "de";

export interface Texts {
  readonly shareHeadline: string;
}

export const TEXTS: Readonly<Record<Language, Texts>> = {
  en: {
    shareHeadline: "Share a bop.",
  },
  de: {
    shareHeadline: "Teilen.",
  },
};
