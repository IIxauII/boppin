// Written by libs/texts/generate.mjs from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.

export type Language = "en" | "de";

export interface Texts {
  readonly sitePitch: string;
  readonly homeLink: string;
  readonly privacyLink: string;
  readonly convertSongLink: string;
  readonly landingDescription: (values: { musicApps: string }) => string;
  readonly orList: (values: { last: string; list: string }) => string;
  readonly linksOpenIn: (values: { musicApp: string }) => string;
  readonly changeMusicApp: string;
  readonly changeMenuLabel: string;
  readonly askEachTime: string;
}

export const TEXTS: Readonly<Record<Language, Texts>> = {
  en: {
    sitePitch: "Paste a song link or type a song, get one short link that opens in every music app.",
    homeLink: "boppin, home",
    privacyLink: "Privacy and terms",
    convertSongLink: "Convert a song link",
    landingDescription: (values) => "Paste a song link from " + values.musicApps + ", or type a song's name, and get one short link that opens in every music app.",
    orList: (values) => values.list + " or " + values.last,
    linksOpenIn: (values) => "Links open in " + values.musicApp,
    changeMusicApp: "Change",
    changeMenuLabel: "Open links in",
    askEachTime: "Ask each time",
  },
  de: {
    sitePitch: "Füg einen Songlink ein oder tipp einen Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.",
    homeLink: "boppin, Startseite",
    privacyLink: "Datenschutz und Nutzungsbedingungen",
    convertSongLink: "Songlink umwandeln",
    landingDescription: (values) => "Füg einen Songlink von " + values.musicApps + " ein oder tipp den Namen eines Songs, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.",
    orList: (values) => values.list + " oder " + values.last,
    linksOpenIn: (values) => "Links öffnen sich in " + values.musicApp,
    changeMusicApp: "Ändern",
    changeMenuLabel: "Links öffnen in",
    askEachTime: "Jedes Mal fragen",
  },
};
