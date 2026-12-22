// Written by libs/texts/generate.ts from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.

export type Language = "en" | "de";

export interface Texts {
  readonly sitePitch: string;
  readonly homeLink: string;
  readonly back: string;
  readonly privacyLink: string;
  readonly convertSongLink: string;
  readonly landingDescription: (values: { musicApps: string }) => string;
  readonly orList: (values: { last: string; list: string }) => string;
  readonly boppinFor: (values: { phone: string }) => string;
  readonly boppinAppLine: string;
  readonly storeTest: (values: { store: string }) => string;
  readonly testGroup: string;
  readonly changeMenuLabel: string;
  readonly askEachTime: string;
  readonly pageMissingTitle: string;
  readonly pageMissingText: string;
  readonly bopMissingTitle: string;
  readonly bopMissingText: string;
  readonly failedTitle: string;
  readonly failedText: string;
  readonly emptyPasteBox: string;
  readonly pasteTooLong: string;
  readonly notALink: string;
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
  readonly tryAgain: string;
  readonly takingAWhile: string;
  readonly pasteInsteadSongLink: (values: { musicApps: string }) => string;
  readonly pasteInsteadSongLinkAn: (values: { musicApps: string }) => string;
  readonly pasteInsteadSongLinkOrSong: (values: { musicApps: string }) => string;
  readonly pasteInsteadSongLinkOrSongAn: (values: { musicApps: string }) => string;
  readonly musicAppsOr: (values: { musicApp: string; musicApps: string }) => string;
  readonly pasteBoxLabel: string;
  readonly pasteBoxPlaceholder: string;
  readonly pasteBoxNeedsScript: string;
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
  readonly bopPageDescription: string;
  readonly openIn: (values: { musicApp: string }) => string;
  readonly searchIn: (values: { musicApp: string }) => string;
  readonly listenOn: string;
  readonly moreMusicApps: string;
  readonly settings: string;
  readonly sourceCode: string;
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
  readonly privacyTitle: string;
  readonly privacyDescription: string;
  readonly privacyUpdated: (values: { date: string }) => string;
  readonly privacyIntro: string;
  readonly privacyContactHeading: string;
  readonly privacyContactWhat: (values: { email: string; tracker: string }) => string;
  readonly privacyTrackerLink: string;
  readonly privacyKeptHeading: string;
  readonly privacyKeptWhat: string;
  readonly privacyLogsHeading: string;
  readonly privacyLogsWhat: string;
  readonly privacyCountryHeading: string;
  readonly privacyCountryWhat: string;
  readonly privacyCookieHeading: string;
  readonly privacyCookieWhat: (values: { cookieName: string }) => string;
  readonly privacyCookieAsked: (values: { asked: string }) => string;
  readonly privacyCookieRemove: string;
  readonly privacyPastedHeading: string;
  readonly privacyPastedWhat: string;
  readonly privacySongLinkSentWhat: string;
  readonly privacyCoverArtHeading: string;
  readonly privacyCoverArtWhat: string;
  readonly privacyRecipientsHeading: string;
  readonly privacyRecipientsCloudflare: string;
  readonly privacyRecipientsMusicApps: string;
  readonly privacyRecipientsYoutube: (values: { googlePrivacyPolicy: string }) => string;
  readonly privacyGooglePolicyLink: string;
  readonly privacyRecipientsLeaving: string;
  readonly privacyRightsHeading: string;
  readonly privacyRightsWhat: string;
  readonly privacyRightsHow: (values: { email: string }) => string;
  readonly privacyRightsComplain: string;
  readonly privacyTermsHeading: string;
  readonly privacyTermsWhat: (values: { youtubeTerms: string }) => string;
  readonly privacyYoutubeTermsLink: string;
  readonly supportTitle: string;
  readonly supportDescription: string;
  readonly supportShareSheetHeading: string;
  readonly supportShareSheetWhat: string;
  readonly supportWrongSongHeading: string;
  readonly supportWrongSongWhat: string;
  readonly supportWrongMusicAppHeading: string;
  readonly supportWrongMusicAppWhat: string;
  readonly supportContactHeading: string;
  readonly supportContactWhat: (values: { email: string; tracker: string }) => string;
  readonly supportTrackerLink: string;
}

export const TEXTS: Readonly<Record<Language, Texts>> = {
  en: {
    sitePitch: "Paste a song link or search for a song, get one short link that opens in every music app.",
    homeLink: "boppin, home",
    back: "Back",
    privacyLink: "Privacy and terms",
    convertSongLink: "Convert a song link",
    landingDescription: (values) => "Paste a song link from " + values.musicApps + ", or search for a song, and get one short link that opens in every music app.",
    orList: (values) => values.list + " or " + values.last,
    boppinFor: (values) => "boppin for " + values.phone,
    boppinAppLine: "Share a song straight from your music app.",
    storeTest: (values) => values.store + " (test)",
    testGroup: "Test group",
    changeMenuLabel: "Open links in",
    askEachTime: "Ask each time",
    pageMissingTitle: "404",
    pageMissingText: "That page doesn't exist.",
    bopMissingTitle: "This link doesn't exist",
    bopMissingText: "It may have been mistyped. You can make a new one in a few seconds.",
    failedTitle: "Something went wrong",
    failedText: "That's on boppin, not on you. Try again in a moment.",
    emptyPasteBox: "Nothing to convert yet.",
    pasteTooLong: "That's too long to be a song link.",
    notALink: "That doesn't look like a link.",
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
    tryAgain: "Try again",
    takingAWhile: "A music app is taking a while.",
    pasteInsteadSongLink: (values) => "Paste a " + values.musicApps + " song link.",
    pasteInsteadSongLinkAn: (values) => "Paste an " + values.musicApps + " song link.",
    pasteInsteadSongLinkOrSong: (values) => "Paste a " + values.musicApps + " song link, or search for a song.",
    pasteInsteadSongLinkOrSongAn: (values) => "Paste an " + values.musicApps + " song link, or search for a song.",
    musicAppsOr: (values) => values.musicApps + " or " + values.musicApp,
    pasteBoxLabel: "Song link or name",
    pasteBoxPlaceholder: "Paste a link or search",
    pasteBoxNeedsScript: "boppin needs JavaScript to convert a song link.",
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
    bopPageDescription: "Listen on the music app you use.",
    openIn: (values) => "Open in " + values.musicApp,
    searchIn: (values) => values.musicApp + " search",
    listenOn: "Listen on",
    moreMusicApps: "More apps",
    settings: "Settings",
    sourceCode: "Source code",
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
    privacyTitle: "Privacy policy and terms",
    privacyDescription: "What boppin knows about you, who else receives it, and the terms of using boppin.",
    privacyUpdated: (values) => "Last updated " + values.date,
    privacyIntro: "boppin turns a song link into one short link that opens in every music app. This page covers boppin.de and the boppin apps. boppin has no accounts, no ads and no trackers, and it never asks who you are. What it does read or keep is listed here. By using boppin you agree to this page.",
    privacyContactHeading: "Contact",
    privacyContactWhat: (values) => "Write to " + values.email + ". Bugs can also go to " + values.tracker + ".",
    privacyTrackerLink: "boppin's public issue list on GitHub",
    privacyKeptHeading: "What boppin reads and keeps",
    privacyKeptWhat: "Each of these rests on boppin's legitimate interest in running the service you use and keeping it working (Art. 6(1)(f) GDPR).",
    privacyLogsHeading: "Request log",
    privacyLogsWhat: "Cloudflare, which hosts boppin, logs each request: the address asked for, the time, and details such as your IP address, your browser or the boppin app, and your approximate location. One request in ten also gets a trace of how long each step took, which can hold the words of a song search. boppin uses this only to find faults and stop abuse, for example by limiting how many song searches one IP address can make. The logs and traces are deleted after 7 days.",
    privacyCountryHeading: "Your country",
    privacyCountryWhat: "boppin reads the country Cloudflare gives for your connection, to put the music apps people use there first. boppin does not store it.",
    privacyCookieHeading: "Your saved music app",
    privacyCookieWhat: (values) => "If you choose to open boppin links straight in one music app, boppin remembers that app on your device: in a browser as a cookie named " + values.cookieName + ", kept for one year, and in a boppin app as a setting. The boppin apps keep a few other settings there too, such as whether you've seen the first-open slides.",
    privacyCookieAsked: (values) => "The first time you open a music app from a bop page while none is saved, boppin.de asks whether to go straight to it next time. So that it asks only once, the same cookie then holds " + values.asked + " in place of a music app, until you save one.",
    privacyCookieRemove: "To remove the cookie, choose “Ask each time” under “Open links in” in boppin.de's Settings or “Stop auto-opening” at the foot of a bop page, or clear your browser's cookies for boppin; deleting a boppin app removes its settings. boppin sets no other cookie and keeps nothing else in your browser.",
    privacyPastedHeading: "What you paste, share or type",
    privacyPastedWhat: "A song link you paste or share is kept for as long as boppin runs, so that its boppin short link keeps working. It is kept without anything after its address, such as a sharing code, and with nothing that says who it came from. Words you type to find a song go to Deezer, which does the search, with nothing that says who typed them. boppin does not keep them, apart from the trace above.",
    privacySongLinkSentWhat: "A music app's song link that you send on with “Open in my music app”, or that a boppin app opens for you once “Links from other music apps” is set up, counts as pasted: the boppin app sends it to boppin, which finds the song and keeps the link as above. A link the boppin app recognises as already for your saved music app isn't sent. On the iPhone, “Links from other music apps” is boppin's Safari extension: it runs only on music apps' sites, reads only the address of a page you open there, doesn't keep it, and sends nothing else.",
    privacyCoverArtHeading: "Cover art",
    privacyCoverArtWhat: "Cover art loads straight from the music app it comes from, such as Spotify, Apple Music or Deezer, so that app's servers see your IP address and your browser or the boppin app.",
    privacyRecipientsHeading: "Who else receives data",
    privacyRecipientsCloudflare: "Cloudflare, Inc., which hosts boppin, processes every request on boppin's behalf, including your IP address. Cloudflare is based in the USA; it transfers data there under its certification to the EU-U.S. Data Privacy Framework.",
    privacyRecipientsMusicApps: "The music apps boppin asks about songs, and MusicBrainz, receive song details and song links only, and Deezer the words of a song search, never anything about you.",
    privacyRecipientsYoutube: (values) => "boppin uses YouTube API Services to find songs on YouTube Music. YouTube receives a song's title and artist, or a pasted video's ID, and nothing about you. Google's handling of data is described in the " + values.googlePrivacyPolicy + ".",
    privacyGooglePolicyLink: "Google Privacy Policy",
    privacyRecipientsLeaving: "When you open a link to a music app, you leave boppin; that app's own privacy policy applies.",
    privacyRightsHeading: "Your rights",
    privacyRightsWhat: "You have the right to access the data boppin holds about you, to have it corrected, to its erasure, to restrict its processing, to receive it in a portable form, and to object to processing based on legitimate interest (Art. 15 to 21 GDPR). boppin keeps no names or accounts, so it may not be able to tell which data is about you unless you say what to look for (Art. 11 GDPR).",
    privacyRightsHow: (values) => "To use them, or to ask for data about you or a bop to be deleted, write to " + values.email + ".",
    privacyRightsComplain: "You also have the right to complain to a data protection supervisory authority (Art. 77 GDPR).",
    privacyTermsHeading: "Terms",
    privacyTermsWhat: (values) => "boppin is free to use and comes as it is: a link it finds may be wrong or may stop working. By using boppin you agree to these terms, and, because boppin uses YouTube API Services, you agree to be bound by the " + values.youtubeTerms + ".",
    privacyYoutubeTermsLink: "YouTube Terms of Service",
    supportTitle: "Support",
    supportDescription: "Help with boppin, and how to reach it.",
    supportShareSheetHeading: "boppin isn't in the share sheet",
    supportShareSheetWhat: "Many music apps show their own share screen first: tap More there, then boppin. To keep boppin at the front on an iPhone, tap More at the end of the apps in the share sheet, then Edit, and add boppin to Favorites.",
    supportWrongSongHeading: "A link opens the wrong song, or none",
    supportWrongSongWhat: "When boppin hasn't found a song in a music app, it looks again the next time the bop's page is opened, a day or more after it last looked. If a link opens the wrong song, write to boppin with the bop's short link and the music app it's wrong in.",
    supportWrongMusicAppHeading: "Links open in the wrong music app",
    supportWrongMusicAppWhat: "In the boppin app, go to Settings, then “Open links in”. In a browser, go to Settings on boppin.de, then “Open links in”, or choose “Stop auto-opening” at the foot of a bop's page.",
    supportContactHeading: "Get in touch",
    supportContactWhat: (values) => "Write to " + values.email + " with any question about boppin. Bugs and ideas can also go to " + values.tracker + ", where everyone can read them.",
    supportTrackerLink: "boppin's public tracker on GitHub",
  },
  de: {
    sitePitch: "Füg einen Songlink ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.",
    homeLink: "boppin, Startseite",
    back: "Zurück",
    privacyLink: "Datenschutz und Nutzungsbedingungen",
    convertSongLink: "Songlink umwandeln",
    landingDescription: (values) => "Füg einen Songlink von " + values.musicApps + " ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.",
    orList: (values) => values.list + " oder " + values.last,
    boppinFor: (values) => "boppin für " + values.phone,
    boppinAppLine: "Teile einen Song direkt aus deiner Musik-App.",
    storeTest: (values) => values.store + " (Test)",
    testGroup: "Testgruppe",
    changeMenuLabel: "Links öffnen in",
    askEachTime: "Jedes Mal fragen",
    pageMissingTitle: "404",
    pageMissingText: "Diese Seite gibt es nicht.",
    bopMissingTitle: "Diesen Link gibt es nicht",
    bopMissingText: "Vielleicht ist ein Tippfehler drin. Einen neuen erstellst du in ein paar Sekunden.",
    failedTitle: "Etwas ist schiefgelaufen",
    failedText: "Das liegt an boppin, nicht an dir. Versuch es gleich noch mal.",
    emptyPasteBox: "Noch nichts zum Umwandeln.",
    pasteTooLong: "Das ist zu lang für einen Songlink.",
    notALink: "Das sieht nicht nach einem Link aus.",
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
    tryAgain: "Noch mal versuchen",
    takingAWhile: "Eine Musik-App braucht gerade etwas länger.",
    pasteInsteadSongLink: (values) => "Füg einen Songlink von " + values.musicApps + " ein.",
    pasteInsteadSongLinkAn: (values) => "Füg einen Songlink von " + values.musicApps + " ein.",
    pasteInsteadSongLinkOrSong: (values) => "Füg einen Songlink von " + values.musicApps + " ein oder such nach einem Song.",
    pasteInsteadSongLinkOrSongAn: (values) => "Füg einen Songlink von " + values.musicApps + " ein oder such nach einem Song.",
    musicAppsOr: (values) => values.musicApps + " oder " + values.musicApp,
    pasteBoxLabel: "Songlink oder -name",
    pasteBoxPlaceholder: "Link einfügen oder suchen",
    pasteBoxNeedsScript: "boppin braucht JavaScript, um einen Songlink umzuwandeln.",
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
    bopPageDescription: "Hör den Song in deiner Musik-App.",
    openIn: (values) => "In " + values.musicApp + " öffnen",
    searchIn: (values) => "In " + values.musicApp + " suchen",
    listenOn: "Hören auf",
    moreMusicApps: "Weitere Apps",
    settings: "Einstellungen",
    sourceCode: "Quellcode",
    coverArtFor: (values) => "Cover von " + values.song,
    coverOf: (values) => "Cover von " + values.album,
    copyLink: "Link kopieren",
    copied: "Kopiert",
    copyFailed: "Kopieren fehlgeschlagen",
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
    privacyTitle: "Datenschutzerklärung und Nutzungsbedingungen",
    privacyDescription: "Was boppin über dich weiß, wer es außerdem bekommt, und die Bedingungen für die Nutzung von boppin.",
    privacyUpdated: (values) => "Zuletzt aktualisiert am " + values.date,
    privacyIntro: "boppin macht aus einem Songlink einen kurzen Link, der sich in jeder Musik-App öffnet. Diese Seite gilt für boppin.de und die boppin-Apps. Es gibt keine Konten, keine Werbung und keine Tracker, und boppin fragt nie, wer du bist. Was es trotzdem liest oder speichert, steht hier. Wenn du boppin nutzt, stimmst du dieser Seite zu.",
    privacyContactHeading: "Kontakt",
    privacyContactWhat: (values) => "Schreib an " + values.email + ". Fehler kannst du auch in der " + values.tracker + " melden.",
    privacyTrackerLink: "öffentlichen Issue-Liste von boppin auf GitHub",
    privacyKeptHeading: "Was boppin liest und speichert",
    privacyKeptWhat: "Rechtsgrundlage ist jeweils das berechtigte Interesse von boppin, den Dienst bereitzustellen, den du nutzt, und ihn am Laufen zu halten (Art. 6 Abs. 1 lit. f DSGVO).",
    privacyLogsHeading: "Anfrage-Log",
    privacyLogsWhat: "Cloudflare, der Host von boppin, protokolliert jede Anfrage: die angefragte Adresse, die Uhrzeit und Angaben wie deine IP-Adresse, deinen Browser oder die boppin-App und deinen ungefähren Standort. Bei einer von zehn Anfragen wird außerdem aufgezeichnet, wie lange jeder Schritt gedauert hat; so eine Aufzeichnung kann die Wörter einer Songsuche enthalten. boppin nutzt das nur, um Fehler zu finden und Missbrauch zu stoppen, etwa indem es begrenzt, wie viele Songsuchen eine IP-Adresse machen kann. Die Logs und Aufzeichnungen werden nach 7 Tagen gelöscht.",
    privacyCountryHeading: "Dein Land",
    privacyCountryWhat: "boppin liest das Land, das Cloudflare für deine Verbindung angibt, um die Musik-Apps zuerst zu zeigen, die Leute dort nutzen. boppin speichert es nicht.",
    privacyCookieHeading: "Deine gespeicherte Musik-App",
    privacyCookieWhat: (values) => "Wenn du boppin-Links direkt in einer Musik-App öffnen willst, merkt sich boppin diese App auf deinem Gerät: im Browser als Cookie namens " + values.cookieName + ", ein Jahr lang, und in einer boppin-App als Einstellung. Die boppin-Apps speichern dort noch ein paar weitere Einstellungen, etwa ob du die Folien beim ersten Öffnen gesehen hast.",
    privacyCookieAsked: (values) => "Wenn du zum ersten Mal von einer Bop-Seite aus eine Musik-App öffnest und keine gespeichert ist, fragt boppin.de, ob es dich nächstes Mal direkt dorthin bringen soll. Damit es nur einmal fragt, enthält dasselbe Cookie danach " + values.asked + " statt einer Musik-App, bis du eine speicherst.",
    privacyCookieRemove: "Um das Cookie zu entfernen, wähl in den Einstellungen von boppin.de unter „Links öffnen in“ „Jedes Mal fragen“ oder unten auf einer Bop-Seite „… nicht mehr automatisch öffnen“, oder lösch die Cookies deines Browsers für boppin; wenn du eine boppin-App löschst, sind ihre Einstellungen weg. boppin setzt kein anderes Cookie und speichert sonst nichts in deinem Browser.",
    privacyPastedHeading: "Was du einfügst, teilst oder tippst",
    privacyPastedWhat: "Ein Songlink, den du einfügst oder teilst, wird gespeichert, solange es boppin gibt, damit sein boppin-Kurzlink weiter funktioniert. Er wird ohne alles gespeichert, was nach seiner Adresse kommt, etwa einen Teilen-Code, und ohne etwas, das sagt, von wem er kommt. Wörter, die du tippst, um einen Song zu finden, gehen an Deezer, das die Suche übernimmt, ohne etwas, das sagt, wer sie getippt hat. boppin speichert sie nicht, abgesehen von der Aufzeichnung oben.",
    privacySongLinkSentWhat: "Ein Songlink einer Musik-App, den du mit „In meiner Musik-App öffnen“ weitergibst oder den eine boppin-App für dich öffnet, nachdem du „Links aus anderen Musik-Apps“ eingerichtet hast, zählt als eingefügt: Die boppin-App sendet ihn an boppin, das den Song findet und den Link wie oben speichert. Erkennt die boppin-App, dass ein Link schon zu deiner gespeicherten Musik-App führt, sendet sie ihn nicht. Auf dem iPhone ist „Links aus anderen Musik-Apps“ die Safari-Erweiterung von boppin: Sie läuft nur auf den Websites der Musik-Apps, liest nur die Adresse einer Seite, die du dort öffnest, speichert sie nicht und sendet sonst nichts.",
    privacyCoverArtHeading: "Cover",
    privacyCoverArtWhat: "Cover werden direkt von der Musik-App geladen, von der sie kommen, etwa Spotify, Apple Music oder Deezer. Die Server dieser App sehen also deine IP-Adresse und deinen Browser oder die boppin-App.",
    privacyRecipientsHeading: "Wer außerdem Daten bekommt",
    privacyRecipientsCloudflare: "Cloudflare, Inc., der Host von boppin, verarbeitet jede Anfrage im Auftrag von boppin, auch deine IP-Adresse. Cloudflare sitzt in den USA und überträgt Daten dorthin auf Grundlage seiner Zertifizierung nach dem EU-U.S. Data Privacy Framework.",
    privacyRecipientsMusicApps: "Die Musik-Apps, die boppin nach Songs fragt, und MusicBrainz bekommen nur Songangaben und Songlinks, Deezer auch die Wörter einer Songsuche, nie etwas über dich.",
    privacyRecipientsYoutube: (values) => "boppin nutzt die YouTube API Services, um Songs in YouTube Music zu finden. YouTube bekommt den Titel und Interpreten eines Songs oder die ID eines eingefügten Videos und nichts über dich. Wie Google mit Daten umgeht, steht in der " + values.googlePrivacyPolicy + ".",
    privacyGooglePolicyLink: "Datenschutzerklärung von Google",
    privacyRecipientsLeaving: "Wenn du einen Link zu einer Musik-App öffnest, verlässt du boppin; dann gilt die Datenschutzerklärung dieser App.",
    privacyRightsHeading: "Deine Rechte",
    privacyRightsWhat: "Du hast das Recht auf Auskunft über die Daten, die boppin über dich hat, auf ihre Berichtigung, auf ihre Löschung, auf Einschränkung ihrer Verarbeitung, darauf, sie in einem übertragbaren Format zu bekommen, und das Recht, einer Verarbeitung aufgrund berechtigten Interesses zu widersprechen (Art. 15 bis 21 DSGVO). boppin speichert keine Namen oder Konten und kann deshalb vielleicht nicht erkennen, welche Daten dich betreffen, solange du nicht sagst, wonach es suchen soll (Art. 11 DSGVO).",
    privacyRightsHow: (values) => "Um sie zu nutzen oder um Daten über dich oder einen Bop löschen zu lassen, schreib an " + values.email + ".",
    privacyRightsComplain: "Du hast außerdem das Recht, dich bei einer Datenschutz-Aufsichtsbehörde zu beschweren (Art. 77 DSGVO).",
    privacyTermsHeading: "Nutzungsbedingungen",
    privacyTermsWhat: (values) => "boppin ist kostenlos und wird so bereitgestellt, wie es ist: Ein Link, den es findet, kann falsch sein oder nicht mehr funktionieren. Wenn du boppin nutzt, stimmst du diesen Bedingungen zu, und weil boppin die YouTube API Services nutzt, stimmst du zu, an die " + values.youtubeTerms + " gebunden zu sein.",
    privacyYoutubeTermsLink: "Nutzungsbedingungen von YouTube",
    supportTitle: "Hilfe",
    supportDescription: "Hilfe zu boppin, und wie du boppin erreichst.",
    supportShareSheetHeading: "boppin fehlt im Teilen-Menü",
    supportShareSheetWhat: "Viele Musik-Apps zeigen zuerst ein eigenes Teilen-Fenster: Tippe dort auf Mehr, dann auf boppin. Damit boppin auf dem iPhone vorne bleibt, tippe am Ende der Apps im Teilen-Menü auf Mehr, dann auf Bearbeiten, und füge boppin zu den Favoriten hinzu.",
    supportWrongSongHeading: "Ein Link öffnet den falschen Song oder gar keinen",
    supportWrongSongWhat: "Hat boppin einen Song in einer Musik-App nicht gefunden, sucht es erneut, wenn die Seite des Bops das nächste Mal geöffnet wird, frühestens einen Tag nach der letzten Suche. Öffnet ein Link den falschen Song, schreib boppin den kurzen Link des Bops und die Musik-App, in der er falsch ist.",
    supportWrongMusicAppHeading: "Links öffnen sich in der falschen Musik-App",
    supportWrongMusicAppWhat: "Geh in der boppin-App zu Einstellungen, dann „Links öffnen in“. Im Browser geh auf boppin.de zu Einstellungen, dann „Links öffnen in“, oder wähl unten auf der Seite eines Bops „… nicht mehr automatisch öffnen“.",
    supportContactHeading: "Kontakt",
    supportContactWhat: (values) => "Schreib an " + values.email + ", wenn du eine Frage zu boppin hast. Fehler und Ideen kannst du auch in " + values.tracker + " melden, wo alle sie lesen können.",
    supportTrackerLink: "boppins öffentlichem Tracker auf GitHub",
  },
};
