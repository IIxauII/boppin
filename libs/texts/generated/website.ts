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
  readonly bopPageDescription: string;
  readonly openIn: (values: { musicApp: string }) => string;
  readonly searchIn: (values: { musicApp: string }) => string;
  readonly listenOn: string;
  readonly moreMusicApps: string;
  readonly savedTag: string;
  readonly coverArtFor: (values: { song: string }) => string;
  readonly coverOf: (values: { album: string }) => string;
  readonly copyLink: string;
  readonly copied: string;
  readonly copyFailed: string;
  readonly share: string;
  readonly saveOfferLabel: string;
  readonly saveOffer: (values: { musicApp: string }) => string;
  readonly saveOfferYes: string;
  readonly saveOfferNo: string;
  readonly shareBopLink: string;
  readonly stopAutoOpen: (values: { musicApp: string }) => string;
  readonly noticeSaved: (values: { musicApp: string }) => string;
  readonly undo: string;
  readonly noticeOpensHere: (values: { musicApp: string }) => string;
  readonly noticeStopped: (values: { musicApp: string }) => string;
  readonly noticeSwitched: (values: { musicApp: string }) => string;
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
    bopPageDescription: "Listen on the music app you use.",
    openIn: (values) => "Open in " + values.musicApp,
    searchIn: (values) => values.musicApp + " search",
    listenOn: "Listen on",
    moreMusicApps: "More apps",
    savedTag: "Saved",
    coverArtFor: (values) => "Cover art for " + values.song,
    coverOf: (values) => "Cover of " + values.album,
    copyLink: "Copy link",
    copied: "Copied",
    copyFailed: "Couldn't copy",
    share: "Share",
    saveOfferLabel: "Remember this app",
    saveOffer: (values) => "Go straight to " + values.musicApp + " next time? boppin links will skip this page.",
    saveOfferYes: "Yes, skip it",
    saveOfferNo: "Not now",
    shareBopLink: "Share a bop",
    stopAutoOpen: (values) => "Stop auto-opening " + values.musicApp,
    noticeSaved: (values) => "Done. In this browser, boppin links now go straight to " + values.musicApp + ".",
    undo: "Undo",
    noticeOpensHere: (values) => "Links open in " + values.musicApp + " for you.",
    noticeStopped: (values) => "Links won't open in " + values.musicApp + " automatically any more.",
    noticeSwitched: (values) => "Links now open in " + values.musicApp + ".",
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
    bopPageDescription: "Hör den Song in der Musik-App, die du nutzt.",
    openIn: (values) => "In " + values.musicApp + " öffnen",
    searchIn: (values) => "In " + values.musicApp + " suchen",
    listenOn: "Hören auf",
    moreMusicApps: "Weitere Apps",
    savedTag: "Gespeichert",
    coverArtFor: (values) => "Cover von " + values.song,
    coverOf: (values) => "Cover von " + values.album,
    copyLink: "Link kopieren",
    copied: "Kopiert",
    copyFailed: "Kopieren ging nicht",
    share: "Teilen",
    saveOfferLabel: "Diese App merken",
    saveOffer: (values) => "Nächstes Mal direkt zu " + values.musicApp + "? boppin-Links überspringen dann diese Seite.",
    saveOfferYes: "Ja, überspringen",
    saveOfferNo: "Jetzt nicht",
    shareBopLink: "Bop teilen",
    stopAutoOpen: (values) => values.musicApp + " nicht mehr automatisch öffnen",
    noticeSaved: (values) => "Erledigt. In diesem Browser führen boppin-Links jetzt direkt zu " + values.musicApp + ".",
    undo: "Rückgängig",
    noticeOpensHere: (values) => "Links öffnen sich für dich in " + values.musicApp + ".",
    noticeStopped: (values) => "Links öffnen sich nicht mehr automatisch in " + values.musicApp + ".",
    noticeSwitched: (values) => "Links öffnen sich jetzt in " + values.musicApp + ".",
  },
};
