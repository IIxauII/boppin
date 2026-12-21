// Written by libs/texts/generate.ts from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.

export type Language = "en" | "de";

export interface Texts {
  readonly home: string;
  readonly greeting: (values: { musicApp: string; name: string; song: string }) => string;
  readonly onlyValue: (values: { name: string }) => string;
  readonly gone: string;
  readonly tooLate: (values: { musicApp: string; song: string }) => string;
}

export const TEXTS: Readonly<Record<Language, Texts>> = {
  en: {
    home: "Home",
    greeting: (values) => "Hello, " + values.name + "! \"" + values.song + "\" is on " + values.musicApp + ".",
    onlyValue: (values) => values.name,
    gone: "This link no longer works.",
    tooLate: (values) => values.song + " is no longer available on " + values.musicApp + ".",
  },
  de: {
    home: "Startseite",
    greeting: (values) => "Hallo, " + values.name + "! „" + values.song + "“ gibt es bei " + values.musicApp + ".",
    onlyValue: (values) => values.name,
    gone: "Dieser Link funktioniert nicht mehr.",
    tooLate: (values) => values.song + " ist bei " + values.musicApp + " nicht mehr verfügbar.",
  },
};
