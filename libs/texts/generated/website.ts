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
  readonly pasteBoxLabel: string;
  readonly pasteBoxPlaceholder: string;
  readonly pasteBoxBop: string;
  readonly pasteBoxBopping: string;
  readonly pasteBoxClear: string;
  readonly songSearchListLabel: string;
  readonly songSearchFinding: string;
  readonly songSearchNone: string;
  readonly songSearchShort: (values: { letters: string }) => string;
  readonly songSearchEmpty: string;
  readonly songSearchLimit: string;
  readonly songSearchDown: string;
  readonly songSearchLinkRow: string;
  readonly songSearchIsrcRow: string;
}

export const TEXTS: Readonly<Record<Language, Texts>> = {
  en: {
    sitePitch: "Paste a song link or search for a song, get one short link that opens in every music app.",
    homeLink: "boppin, home",
    privacyLink: "Privacy and terms",
    convertSongLink: "Convert a song link",
    landingDescription: (values) => "Paste a song link from " + values.musicApps + ", or search for a song, and get one short link that opens in every music app.",
    orList: (values) => values.list + " or " + values.last,
    linksOpenIn: (values) => "Links open in " + values.musicApp,
    changeMusicApp: "Change",
    changeMenuLabel: "Open links in",
    askEachTime: "Ask each time",
    pasteBoxLabel: "Song link or name",
    pasteBoxPlaceholder: "Paste a link or search",
    pasteBoxBop: "bop",
    pasteBoxBopping: "bopping",
    pasteBoxClear: "Clear",
    songSearchListLabel: "Songs",
    songSearchFinding: "Finding songs",
    songSearchNone: "No song found. Try other words, or paste a link.",
    songSearchShort: (values) => "Keep typing: a song search needs " + values.letters + " letters.",
    songSearchEmpty: "Paste a song link, or search for a song.",
    songSearchLimit: "Hold your horses. Try again in a minute, or paste a link.",
    songSearchDown: "Song search isn't working right now. Try again in a minute, or paste a link.",
    songSearchLinkRow: "Bop this link",
    songSearchIsrcRow: "Bop this ISRC",
  },
  de: {
    sitePitch: "Füg einen Songlink ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.",
    homeLink: "boppin, Startseite",
    privacyLink: "Datenschutz und Nutzungsbedingungen",
    convertSongLink: "Songlink umwandeln",
    landingDescription: (values) => "Füg einen Songlink von " + values.musicApps + " ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.",
    orList: (values) => values.list + " oder " + values.last,
    linksOpenIn: (values) => "Links öffnen sich in " + values.musicApp,
    changeMusicApp: "Ändern",
    changeMenuLabel: "Links öffnen in",
    askEachTime: "Jedes Mal fragen",
    pasteBoxLabel: "Songlink oder -name",
    pasteBoxPlaceholder: "Link einfügen oder suchen",
    pasteBoxBop: "bop",
    pasteBoxBopping: "bopping",
    pasteBoxClear: "Eingabe löschen",
    songSearchListLabel: "Songs",
    songSearchFinding: "Songs werden gesucht",
    songSearchNone: "Kein Song gefunden. Versuch es mit anderen Wörtern oder füg einen Link ein.",
    songSearchShort: (values) => "Schreib weiter: Eine Songsuche braucht mindestens " + values.letters + " Buchstaben.",
    songSearchEmpty: "Füg einen Songlink ein oder such nach einem Song.",
    songSearchLimit: "Nicht so schnell. Versuch es in einer Minute noch mal oder füg einen Link ein.",
    songSearchDown: "Die Songsuche geht gerade nicht. Versuch es in einer Minute noch mal oder füg einen Link ein.",
    songSearchLinkRow: "Diesen Link boppen",
    songSearchIsrcRow: "Diesen ISRC boppen",
  },
};
