// Written by libs/texts/generate.ts from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.

export type Language = "en" | "de";

export interface Texts {
  readonly pageMissingTitle: string;
  readonly pageMissingText: string;
  readonly bopMissingTitle: string;
  readonly bopMissingText: string;
  readonly failedTitle: string;
  readonly failedText: string;
  readonly emptyPasteBox: string;
  readonly pasteTooLong: string;
  readonly notALink: string;
  readonly songSearchNeedsScript: string;
  readonly unknownSite: string;
  readonly notASourceMusicApp: (values: { musicApp: string }) => string;
  readonly boppinLinkNotABop: string;
  readonly noSuchBop: string;
  readonly notASong: string;
  readonly notASongLink: (values: { musicApp: string }) => string;
  readonly musicAppShortLinkNotASong: string;
  readonly musicAppHasNoSong: (values: { musicApp: string }) => string;
  readonly isrcNotFound: (values: { isrc: string }) => string;
  readonly songNotFound: string;
  readonly musicAppNotAnswering: string;
  readonly lookFailed: string;
  readonly pasteLimit: string;
  readonly noSuchEndpoint: string;
  readonly appTooOld: string;
  readonly pasteInsteadSongLink: (values: { musicApps: string }) => string;
  readonly pasteInsteadSongLinkAn: (values: { musicApps: string }) => string;
  readonly pasteInsteadSongLinkOrSong: (values: { musicApps: string }) => string;
  readonly pasteInsteadSongLinkOrSongAn: (values: { musicApps: string }) => string;
  readonly musicAppsOr: (values: { musicApp: string; musicApps: string }) => string;
  readonly songSearchShort: (values: { letters: string }) => string;
  readonly songSearchLimit: string;
  readonly songSearchDown: string;
}

export const TEXTS: Readonly<Record<Language, Texts>> = {
  en: {
    pageMissingTitle: "404",
    pageMissingText: "That page doesn't exist.",
    bopMissingTitle: "This link doesn't exist",
    bopMissingText: "It may have been mistyped. You can make a new one in a few seconds.",
    failedTitle: "Something went wrong",
    failedText: "That's on boppin, not on you. Try again in a moment.",
    emptyPasteBox: "Nothing to convert yet.",
    pasteTooLong: "That's too long to be a song link.",
    notALink: "That doesn't look like a link.",
    songSearchNeedsScript: "Song search needs JavaScript.",
    unknownSite: "boppin doesn't know that site.",
    notASourceMusicApp: (values) => values.musicApp + " links can't be converted yet.",
    boppinLinkNotABop: "That boppin link doesn't point to a song.",
    noSuchBop: "That boppin link doesn't exist any more.",
    notASong: "boppin converts single songs for now, not albums, playlists or artists.",
    notASongLink: (values) => "That " + values.musicApp + " link doesn't point to a song.",
    musicAppShortLinkNotASong: "That short link doesn't lead to a song.",
    musicAppHasNoSong: (values) => values.musicApp + " doesn't have a song at that link.",
    isrcNotFound: (values) => "boppin couldn't find a song with the ISRC " + values.isrc + ".",
    songNotFound: "boppin couldn't find this song.",
    musicAppNotAnswering: "A music service isn't answering right now. Try again in a minute.",
    lookFailed: "A music service didn't answer. Try again in a minute.",
    pasteLimit: "Hold your horses. Try again in a minute.",
    noSuchEndpoint: "boppin can't answer that. Updating boppin may help.",
    appTooOld: "This version of boppin no longer works. Update boppin to keep using it.",
    pasteInsteadSongLink: (values) => "Paste a " + values.musicApps + " song link.",
    pasteInsteadSongLinkAn: (values) => "Paste an " + values.musicApps + " song link.",
    pasteInsteadSongLinkOrSong: (values) => "Paste a " + values.musicApps + " song link, or search for a song.",
    pasteInsteadSongLinkOrSongAn: (values) => "Paste an " + values.musicApps + " song link, or search for a song.",
    musicAppsOr: (values) => values.musicApps + " or " + values.musicApp,
    songSearchShort: (values) => "Keep typing: a song search needs " + values.letters + " letters.",
    songSearchLimit: "Hold your horses. Try again in a minute, or paste a link.",
    songSearchDown: "Song search isn't working right now. Try again in a minute, or paste a link.",
  },
  de: {
    pageMissingTitle: "404",
    pageMissingText: "Diese Seite gibt es nicht.",
    bopMissingTitle: "Diesen Link gibt es nicht",
    bopMissingText: "Vielleicht ist ein Tippfehler drin. Einen neuen erstellst du in ein paar Sekunden.",
    failedTitle: "Etwas ist schiefgelaufen",
    failedText: "Das liegt an boppin, nicht an dir. Versuch es gleich noch mal.",
    emptyPasteBox: "Noch nichts zum Umwandeln.",
    pasteTooLong: "Das ist zu lang für einen Songlink.",
    notALink: "Das sieht nicht nach einem Link aus.",
    songSearchNeedsScript: "Die Songsuche braucht JavaScript.",
    unknownSite: "boppin kennt diese Website nicht.",
    notASourceMusicApp: (values) => "Links von " + values.musicApp + " lassen sich noch nicht umwandeln.",
    boppinLinkNotABop: "Dieser boppin-Link führt zu keinem Song.",
    noSuchBop: "Diesen boppin-Link gibt es nicht mehr.",
    notASong: "boppin wandelt bisher nur einzelne Songs um, keine Alben, Playlists oder Künstler.",
    notASongLink: (values) => "Dieser Link von " + values.musicApp + " führt zu keinem Song.",
    musicAppShortLinkNotASong: "Dieser Kurzlink führt zu keinem Song.",
    musicAppHasNoSong: (values) => values.musicApp + " hat unter diesem Link keinen Song.",
    isrcNotFound: (values) => "boppin hat keinen Song mit der ISRC " + values.isrc + " gefunden.",
    songNotFound: "boppin hat diesen Song nicht gefunden.",
    musicAppNotAnswering: "Ein Musikdienst antwortet gerade nicht. Versuch es in einer Minute noch mal.",
    lookFailed: "Ein Musikdienst hat nicht geantwortet. Versuch es in einer Minute noch mal.",
    pasteLimit: "Nicht so schnell. Versuch es in einer Minute noch mal.",
    noSuchEndpoint: "Darauf kann boppin nicht antworten. Ein Update von boppin hilft vielleicht.",
    appTooOld: "Diese Version von boppin funktioniert nicht mehr. Aktualisiere boppin, um es weiter zu nutzen.",
    pasteInsteadSongLink: (values) => "Füg einen Songlink von " + values.musicApps + " ein.",
    pasteInsteadSongLinkAn: (values) => "Füg einen Songlink von " + values.musicApps + " ein.",
    pasteInsteadSongLinkOrSong: (values) => "Füg einen Songlink von " + values.musicApps + " ein oder such nach einem Song.",
    pasteInsteadSongLinkOrSongAn: (values) => "Füg einen Songlink von " + values.musicApps + " ein oder such nach einem Song.",
    musicAppsOr: (values) => values.musicApps + " oder " + values.musicApp,
    songSearchShort: (values) => "Schreib weiter: Eine Songsuche braucht mindestens " + values.letters + " Buchstaben.",
    songSearchLimit: "Nicht so schnell. Versuch es in einer Minute noch mal oder füg einen Link ein.",
    songSearchDown: "Die Songsuche geht gerade nicht. Versuch es in einer Minute noch mal oder füg einen Link ein.",
  },
};
