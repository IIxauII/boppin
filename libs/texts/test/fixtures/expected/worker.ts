// Written by libs/texts/generate.mjs from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.

export type Language = "en" | "de";

export interface Texts {
  readonly home: string;
  readonly gone: string;
}

export const TEXTS: Readonly<Record<Language, Texts>> = {
  en: {
    home: "Home",
    gone: "That's gone.",
  },
  de: {
    home: "Startseite",
    gone: "Das ist weg.",
  },
};
