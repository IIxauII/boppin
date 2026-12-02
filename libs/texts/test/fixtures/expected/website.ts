// Written by libs/texts/generate.mjs from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.

export type Language = "en" | "de";

export interface Texts {
  readonly home: string;
  readonly greeting: (values: { musicApp: string; name: string; song: string }) => string;
  readonly onlyValue: (values: { name: string }) => string;
}

export const TEXTS: Readonly<Record<Language, Texts>> = {
  en: {
    home: "Home",
    greeting: (values) => "Hello, " + values.name + "! \"" + values.song + "\" is on " + values.musicApp + ".",
    onlyValue: (values) => values.name,
  },
  de: {
    home: "Startseite",
    greeting: (values) => "Hallo, " + values.name + "! „" + values.song + "“ gibt es bei " + values.musicApp + ".",
    onlyValue: (values) => values.name,
  },
};
