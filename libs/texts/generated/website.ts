// Written by libs/texts/generate.mjs from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.

export type Language = "en" | "de";

export interface Texts {
  readonly sitePitch: string;
  readonly homeLink: string;
  readonly privacyLink: string;
  readonly convertSongLink: string;
}

export const TEXTS: Readonly<Record<Language, Texts>> = {
  en: {
    sitePitch: "Paste a song link or type a song, get one short link that opens in every music app.",
    homeLink: "boppin, home",
    privacyLink: "Privacy and terms",
    convertSongLink: "Convert a song link",
  },
  de: {
    sitePitch: "Füg einen Songlink ein oder tipp einen Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.",
    homeLink: "boppin, Startseite",
    privacyLink: "Datenschutz und Nutzungsbedingungen",
    convertSongLink: "Songlink umwandeln",
  },
};
