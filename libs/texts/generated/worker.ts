// Written by libs/texts/generate.mjs from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.

export type Language = "en" | "de";

export interface Texts {
  readonly pageMissingTitle: string;
  readonly pageMissingText: string;
  readonly bopMissingTitle: string;
  readonly bopMissingText: string;
  readonly failedTitle: string;
  readonly failedText: string;
}

export const TEXTS: Readonly<Record<Language, Texts>> = {
  en: {
    pageMissingTitle: "Nothing here",
    pageMissingText: "That page doesn't exist.",
    bopMissingTitle: "This link doesn't exist",
    bopMissingText: "It may have been mistyped. You can make a new one in a few seconds.",
    failedTitle: "Something went wrong",
    failedText: "That's on boppin, not on you. Try again in a moment.",
  },
  de: {
    pageMissingTitle: "Hier ist nichts",
    pageMissingText: "Diese Seite gibt es nicht.",
    bopMissingTitle: "Diesen Link gibt es nicht",
    bopMissingText: "Vielleicht ist ein Tippfehler drin. Einen neuen erstellst du in ein paar Sekunden.",
    failedTitle: "Etwas ist schiefgelaufen",
    failedText: "Das liegt an boppin, nicht an dir. Versuch es gleich noch mal.",
  },
};
