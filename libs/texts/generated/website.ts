// Written by libs/texts/generate.mjs from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.

export type Language = "en" | "de";

export interface Texts {
  readonly sitePitch: string;
  readonly homeLink: string;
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
  readonly privacyTitle: string;
  readonly privacyDescription: string;
  readonly privacyUpdated: (values: { date: string }) => string;
  readonly privacyIntro: string;
  readonly privacyKeptHeading: string;
  readonly privacyCookieHeading: string;
  readonly privacyCookieWhat: (values: { appExample: string; cookieName: string }) => string;
  readonly privacyCookieRemove: string;
  readonly privacyCookieWhy: string;
  readonly privacyAppsHeading: string;
  readonly privacyAppsSent: string;
  readonly privacyAppsLogs: string;
  readonly privacyAppsDevice: string;
  readonly privacyAppsCovers: string;
  readonly privacyBopsHeading: string;
  readonly privacyBopsWhat: string;
  readonly privacyBopsKept: string;
  readonly privacyBopsWhy: string;
  readonly privacySearchHeading: string;
  readonly privacySearchWhat: string;
  readonly privacySearchLimit: string;
  readonly privacySearchWhy: string;
  readonly privacyCountryHeading: string;
  readonly privacyCountryWhat: string;
  readonly privacyCountryWhy: string;
  readonly privacyLogsHeading: string;
  readonly privacyLogsWhat: string;
  readonly privacyLogsWhy: string;
  readonly privacyCoverArtHeading: string;
  readonly privacyCoverArtWhat: string;
  readonly privacyYoutubeHeading: string;
  readonly privacyYoutubeWhat: (values: { googlePrivacyPolicy: string }) => string;
  readonly privacyGooglePolicyLink: string;
  readonly privacyRecipientsHeading: string;
  readonly privacyRecipientsCloudflare: string;
  readonly privacyRecipientsMusicApps: string;
  readonly privacyRecipientsLeaving: string;
  readonly privacyRightsHeading: string;
  readonly privacyRightsWhat: string;
  readonly privacyRightsHow: (values: { email: string }) => string;
  readonly privacyRightsComplain: string;
  readonly privacyContactHeading: string;
  readonly privacyContactWhat: (values: { email: string; tracker: string }) => string;
  readonly privacyTrackerLink: string;
  readonly privacyTermsHeading: string;
  readonly privacyTermsWhat: (values: { youtubeTerms: string }) => string;
  readonly privacyYoutubeTermsLink: string;
  readonly privacyChangesHeading: string;
  readonly privacyChangesWhat: string;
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
    privacyTitle: "Privacy policy and terms",
    privacyDescription: "What boppin keeps, what it reads, who receives it, and the terms of using boppin.",
    privacyUpdated: (values) => "Last updated " + values.date,
    privacyIntro: "boppin turns a song link into one short link that opens in every music app. It has no accounts, no ads, no analytics and no trackers. This page covers boppin.de and the boppin apps. It says what boppin keeps and reads, why, for how long, and who else receives it. By using boppin you agree to it.",
    privacyKeptHeading: "What boppin keeps and reads",
    privacyCookieHeading: "The Saved music app cookie",
    privacyCookieWhat: (values) => "If you choose, in a browser, to open boppin links straight in one music app, boppin sets a cookie named " + values.cookieName + ". It holds only that app's name, for example " + values.appExample + ", and keeps your choice for one year. boppin sets it only when you save an app.",
    privacyCookieRemove: "To remove it, choose “Stop auto-opening” at the foot of a bop page, or clear your browser's cookies for boppin. boppin sets no other cookie and keeps nothing else in your browser: no local storage, no session storage.",
    privacyCookieWhy: "Why: to open links in the app you asked for. The cookie is strictly necessary for that setting, so it needs no consent (Art. 5(3) ePrivacy Directive); the legal basis is boppin's legitimate interest in providing the setting you chose (Art. 6(1)(f) GDPR).",
    privacyAppsHeading: "In the apps",
    privacyAppsSent: "A boppin app sends boppin the text you share or paste, and the words you type into its search, in the body of the request, never in its address. Text a music app shares often carries a code for the person sharing: boppin reads the song link in it and drops the rest, as described under Bops. What happens to the words you type is described under Song search.",
    privacyAppsLogs: "Each request an app makes is logged like any other, with your IP address, and one in ten is traced, as described under Request logs. The text and words in a request's body are not part of its request log.",
    privacyAppsDevice: "On your device, the apps keep three things: the music app you chose to open boppin links in, whether the first-open slides were shown, and whether the app has asked if it should go straight to a music app next time. None of them is sent to boppin. Change the music app in the app's Settings; deleting the app removes all three.",
    privacyAppsCovers: "The apps load cover art straight from the music app it came from, as a browser does (see Cover art). They use no crash or analytics library; Apple and Google may collect crash reports as your device's settings allow.",
    privacyBopsHeading: "Bops",
    privacyBopsWhat: "A bop is one song as boppin knows it: its title, artist, album, length, ISRC (the song's recording code), a link to its cover art, its links in each music app, the song links people pasted or shared for it, and when it was made and last checked. A pasted or shared link is kept without anything after its address, such as a sharing code: a track link as the track's plain address (a YouTube link as its video's address in YouTube Music), an app's own short link (like spotify.link/…) as its address alone.",
    privacyBopsKept: "A bop is not tied to the person who made it: boppin keeps no name, account, cookie or IP address with it. Bops are kept for as long as boppin runs, so a boppin short link keeps working.",
    privacyBopsWhy: "Why: to give every boppin short link the same song and links each time it opens (Art. 6(1)(f) GDPR, legitimate interest).",
    privacySearchHeading: "Song search",
    privacySearchWhat: "When you type words into the box instead of pasting a link, boppin sends the words so far to Deezer each time you pause, and when you press Enter, and shows up to five songs Deezer finds under the box. boppin keeps none of the words you type: its own log line for a song search holds only how many characters they had and how many songs came back. A trace of one request in ten can hold them, as described under Request logs. A song you pick becomes a bop, as a pasted link does.",
    privacySearchLimit: "To keep scripts from using up song search, boppin counts the song searches from each IP address for one minute, then drops the count.",
    privacySearchWhy: "Why: to find the song you mean, and to keep song search working for everyone (Art. 6(1)(f) GDPR, legitimate interest).",
    privacyCountryHeading: "Your country",
    privacyCountryWhat: "When you open a bop page, or a boppin app shows a bop or the music apps, boppin reads the country Cloudflare gives for your connection, to put the music apps people use in your country first. boppin does not store it.",
    privacyCountryWhy: "Why: to show you the apps you are most likely to use (Art. 6(1)(f) GDPR, legitimate interest).",
    privacyLogsHeading: "Request logs",
    privacyLogsWhat: "boppin's host, Cloudflare, logs each request to boppin: the address asked for, the method, the time, the answer, and other details of the request Cloudflare has. Those details can include your IP address, your browser or the app, and your approximate location. For one request in ten, Cloudflare also keeps a trace of how long each step took; a trace can hold the addresses boppin called, so for a song search the words you typed, and for a pasted short link the link as pasted. boppin's own log lines name songs, bops and errors, never visitors; but a line naming the bop a paste made sits beside Cloudflare's log of that request. The logs and traces are deleted after 7 days.",
    privacyLogsWhy: "Why: to find and fix faults and abuse (Art. 6(1)(f) GDPR, legitimate interest).",
    privacyCoverArtHeading: "Cover art",
    privacyCoverArtWhat: "A song's cover art is loaded straight from the music app it came from, such as Spotify, Apple Music or Deezer. Your browser or the boppin app asks that app's servers for the image, so they see your IP address and your browser or the app. boppin tells your browser not to say which page the image is on.",
    privacyYoutubeHeading: "YouTube",
    privacyYoutubeWhat: (values) => "boppin uses YouTube API Services. To find a song's link in YouTube Music, or to read the song behind a pasted YouTube link, boppin sends YouTube the song's title and artist, or the pasted video's ID, nothing about you, and reads no YouTube account data. Google's handling of data is described in the " + values.googlePrivacyPolicy + ".",
    privacyGooglePolicyLink: "Google Privacy Policy",
    privacyRecipientsHeading: "Who else receives data",
    privacyRecipientsCloudflare: "Cloudflare, Inc., which hosts boppin, processes every request on boppin's behalf, including your IP address. Cloudflare is based in the USA; it transfers data there under its certification to the EU-U.S. Data Privacy Framework.",
    privacyRecipientsMusicApps: "The music apps boppin asks about songs, and MusicBrainz, receive song details and song links only, never anything about you. Deezer receives the words of a song search as well, with nothing that says who typed them.",
    privacyRecipientsLeaving: "When you open a link to a music app, you leave boppin; that app's own privacy policy applies.",
    privacyRightsHeading: "Your rights",
    privacyRightsWhat: "You have the right to access the data boppin holds about you, to have it corrected, to its erasure, to restrict its processing, to receive it in a portable form, and to object to processing based on legitimate interest (Art. 15 to 21 GDPR). boppin keeps no names or accounts, so it may not be able to tell which data is about you unless you say what to look for (Art. 11 GDPR).",
    privacyRightsHow: (values) => "To use them, or to ask for data about you or a bop to be deleted, write to " + values.email + ".",
    privacyRightsComplain: "You also have the right to complain to a data protection supervisory authority (Art. 77 GDPR).",
    privacyContactHeading: "Contact",
    privacyContactWhat: (values) => "To use your rights, or with any question about boppin, write to " + values.email + ". To report a bug, you can also open an issue on " + values.tracker + "; everything there is public.",
    privacyTrackerLink: "boppin's public tracker",
    privacyTermsHeading: "Terms",
    privacyTermsWhat: (values) => "boppin is free to use and comes as it is: a link it finds may be wrong or may stop working. By using boppin you agree to these terms, and, because boppin uses YouTube API Services, you agree to be bound by the " + values.youtubeTerms + ".",
    privacyYoutubeTermsLink: "YouTube Terms of Service",
    privacyChangesHeading: "Changes",
    privacyChangesWhat: "This page changes when boppin starts keeping or reading something new. The date at the top says when it last changed.",
    supportTitle: "Support",
    supportDescription: "Help with boppin, and how to reach it.",
    supportShareSheetHeading: "boppin isn't in the share sheet",
    supportShareSheetWhat: "Many music apps show their own share screen first: tap More there, then boppin. To keep boppin at the front on an iPhone, tap More at the end of the apps in the share sheet, then Edit, and add boppin to Favorites.",
    supportWrongSongHeading: "A link opens the wrong song, or none",
    supportWrongSongWhat: "When boppin hasn't found a song in a music app, it looks again the next time the bop's page is opened, a day or more after it last looked. If a link opens the wrong song, write to boppin with the bop's short link and the music app it's wrong in.",
    supportWrongMusicAppHeading: "Links open in the wrong music app",
    supportWrongMusicAppWhat: "In the boppin app, go to Settings, then “Open links in”. In a browser, choose “Change” beside “Links open in” on boppin.de, or “Stop auto-opening” at the foot of a bop's page.",
    supportContactHeading: "Get in touch",
    supportContactWhat: (values) => "Write to " + values.email + " with any question about boppin. Bugs and ideas can also go to " + values.tracker + ", where everyone can read them.",
    supportTrackerLink: "boppin's public tracker on GitHub",
  },
  de: {
    sitePitch: "Füg einen Songlink ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.",
    homeLink: "boppin, Startseite",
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
    bopPageDescription: "Hör den Song in deiner Musik-App.",
    openIn: (values) => "In " + values.musicApp + " öffnen",
    searchIn: (values) => "In " + values.musicApp + " suchen",
    listenOn: "Hören auf",
    moreMusicApps: "Weitere Apps",
    savedTag: "Gespeichert",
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
    noticeSwitched: (values) => "Links öffnen sich jetzt in " + values.musicApp + ".",
    privacyTitle: "Datenschutzerklärung und Nutzungsbedingungen",
    privacyDescription: "Was boppin speichert, was es liest, wer es bekommt, und die Bedingungen für die Nutzung von boppin.",
    privacyUpdated: (values) => "Zuletzt aktualisiert am " + values.date,
    privacyIntro: "boppin macht aus einem Songlink einen kurzen Link, der sich in jeder Musik-App öffnet. Es gibt keine Konten, keine Werbung, keine Analyse und keine Tracker. Diese Seite gilt für boppin.de und die boppin-Apps. Sie sagt, was boppin speichert und liest, warum, wie lange, und wer es außerdem bekommt. Wenn du boppin nutzt, stimmst du ihr zu.",
    privacyKeptHeading: "Was boppin speichert und liest",
    privacyCookieHeading: "Das Cookie für die gespeicherte Musik-App",
    privacyCookieWhat: (values) => "Wenn du boppin-Links im Browser direkt in einer Musik-App öffnen willst, setzt boppin ein Cookie namens " + values.cookieName + ". Es enthält nur den Namen dieser App, zum Beispiel " + values.appExample + ", und merkt sich deine Wahl ein Jahr lang. boppin setzt es nur, wenn du eine App speicherst.",
    privacyCookieRemove: "Um es zu entfernen, wähl unten auf einer Bop-Seite „Nicht mehr automatisch öffnen“, oder lösch die Cookies deines Browsers für boppin. boppin setzt kein anderes Cookie und speichert sonst nichts in deinem Browser: keinen Local Storage, keinen Session Storage.",
    privacyCookieWhy: "Warum: um Links in der App zu öffnen, die du gewählt hast. Das Cookie ist für diese Einstellung unbedingt erforderlich und braucht deshalb keine Einwilligung (Art. 5 Abs. 3 ePrivacy-Richtlinie); Rechtsgrundlage ist das berechtigte Interesse von boppin, die von dir gewählte Einstellung bereitzustellen (Art. 6 Abs. 1 lit. f DSGVO).",
    privacyAppsHeading: "In den Apps",
    privacyAppsSent: "Eine boppin-App schickt boppin den Text, den du teilst oder einfügst, und die Wörter, die du in ihre Suche tippst, im Inhalt der Anfrage, nie in ihrer Adresse. Text, den eine Musik-App teilt, enthält oft einen Code für die Person, die teilt: boppin liest den Songlink darin und verwirft den Rest, wie unter Bops beschrieben. Was mit den Wörtern geschieht, die du tippst, steht unter Songsuche.",
    privacyAppsLogs: "Jede Anfrage einer App wird wie jede andere protokolliert, mit deiner IP-Adresse, und eine von zehn wird aufgezeichnet, wie unter Anfrage-Logs beschrieben. Text und Wörter im Inhalt einer Anfrage gehören nicht zu ihrem Anfrage-Log.",
    privacyAppsDevice: "Auf deinem Gerät speichern die Apps drei Dinge: die Musik-App, in der du boppin-Links öffnen willst, ob die Folien beim ersten Öffnen gezeigt wurden, und ob die App gefragt hat, ob sie nächstes Mal direkt zu einer Musik-App gehen soll. Nichts davon wird an boppin geschickt. Die Musik-App änderst du in den Einstellungen der App; wenn du die App löschst, sind alle drei weg.",
    privacyAppsCovers: "Die Apps laden das Cover direkt von der Musik-App, von der es kommt, wie ein Browser (siehe Cover). Sie nutzen keine Bibliothek für Absturzberichte oder Analyse; Apple und Google erfassen vielleicht Absturzberichte, soweit die Einstellungen deines Geräts es erlauben.",
    privacyBopsHeading: "Bops",
    privacyBopsWhat: "Ein Bop ist ein Song, wie boppin ihn kennt: Titel, Interpret, Album, Länge, ISRC (der Aufnahmecode des Songs), ein Link zum Cover, seine Links in jeder Musik-App, die Songlinks, die Leute dafür eingefügt oder geteilt haben, und wann er erstellt und zuletzt geprüft wurde. Ein eingefügter oder geteilter Link wird ohne alles gespeichert, was nach seiner Adresse kommt, etwa einen Teilen-Code: ein Track-Link als die reine Adresse des Tracks (ein YouTube-Link als die Adresse seines Videos in YouTube Music), der eigene Kurzlink einer App (wie spotify.link/…) nur als seine Adresse.",
    privacyBopsKept: "Ein Bop ist nicht mit der Person verknüpft, die ihn erstellt hat: boppin speichert dazu keinen Namen, kein Konto, kein Cookie und keine IP-Adresse. Bops werden gespeichert, solange es boppin gibt, damit ein boppin-Kurzlink weiter funktioniert.",
    privacyBopsWhy: "Warum: damit jeder boppin-Kurzlink bei jedem Öffnen denselben Song und dieselben Links zeigt (Art. 6 Abs. 1 lit. f DSGVO, berechtigtes Interesse).",
    privacySearchHeading: "Songsuche",
    privacySearchWhat: "Wenn du Wörter in das Feld tippst, statt einen Link einzufügen, schickt boppin die bisher getippten Wörter an Deezer, jedes Mal wenn du kurz innehältst und wenn du Enter drückst, und zeigt unter dem Feld bis zu fünf Songs, die Deezer findet. boppin speichert keines der Wörter, die du tippst: Seine eigene Logzeile für eine Songsuche enthält nur, wie viele Zeichen sie hatten und wie viele Songs zurückkamen. Die Aufzeichnung einer von zehn Anfragen kann sie enthalten, wie unter Anfrage-Logs beschrieben. Ein Song, den du auswählst, wird zu einem Bop, wie ein eingefügter Link.",
    privacySearchLimit: "Damit Skripte die Songsuche nicht aufbrauchen, zählt boppin die Songsuchen von jeder IP-Adresse eine Minute lang und verwirft die Zahl dann.",
    privacySearchWhy: "Warum: um den Song zu finden, den du meinst, und damit die Songsuche für alle funktioniert (Art. 6 Abs. 1 lit. f DSGVO, berechtigtes Interesse).",
    privacyCountryHeading: "Dein Land",
    privacyCountryWhat: "Wenn du eine Bop-Seite öffnest oder eine boppin-App einen Bop oder die Musik-Apps zeigt, liest boppin das Land, das Cloudflare für deine Verbindung angibt, um die Musik-Apps zuerst zu zeigen, die Leute in deinem Land nutzen. boppin speichert es nicht.",
    privacyCountryWhy: "Warum: um dir die Apps zu zeigen, die du am wahrscheinlichsten nutzt (Art. 6 Abs. 1 lit. f DSGVO, berechtigtes Interesse).",
    privacyLogsHeading: "Anfrage-Logs",
    privacyLogsWhat: "Cloudflare, der Host von boppin, protokolliert jede Anfrage an boppin: die angefragte Adresse, die Methode, die Uhrzeit, die Antwort und weitere Angaben zur Anfrage, die Cloudflare vorliegen. Dazu können deine IP-Adresse, dein Browser oder die App und dein ungefährer Standort gehören. Bei einer von zehn Anfragen speichert Cloudflare außerdem eine Aufzeichnung, wie lange jeder Schritt gedauert hat; eine Aufzeichnung kann die Adressen enthalten, die boppin aufgerufen hat, bei einer Songsuche also die Wörter, die du getippt hast, und bei einem eingefügten Kurzlink den Link, wie du ihn eingefügt hast. Die eigenen Logzeilen von boppin nennen Songs, Bops und Fehler, nie Besucher; aber eine Zeile, die den Bop nennt, den ein Einfügen erstellt hat, steht neben dem Log, das Cloudflare von dieser Anfrage hat. Die Logs und Aufzeichnungen werden nach 7 Tagen gelöscht.",
    privacyLogsWhy: "Warum: um Fehler und Missbrauch zu finden und zu beheben (Art. 6 Abs. 1 lit. f DSGVO, berechtigtes Interesse).",
    privacyCoverArtHeading: "Cover",
    privacyCoverArtWhat: "Das Cover eines Songs wird direkt von der Musik-App geladen, von der es kommt, etwa Spotify, Apple Music oder Deezer. Dein Browser oder die boppin-App fragt die Server dieser App nach dem Bild, sie sehen also deine IP-Adresse und deinen Browser oder die App. boppin sagt deinem Browser, nicht zu verraten, auf welcher Seite das Bild ist.",
    privacyYoutubeHeading: "YouTube",
    privacyYoutubeWhat: (values) => "boppin nutzt die YouTube API Services. Um den Link eines Songs in YouTube Music zu finden oder den Song hinter einem eingefügten YouTube-Link zu lesen, schickt boppin YouTube den Titel und Interpreten des Songs oder die ID des eingefügten Videos, nichts über dich, und liest keine Daten aus YouTube-Konten. Wie Google mit Daten umgeht, steht in der " + values.googlePrivacyPolicy + ".",
    privacyGooglePolicyLink: "Datenschutzerklärung von Google",
    privacyRecipientsHeading: "Wer außerdem Daten bekommt",
    privacyRecipientsCloudflare: "Cloudflare, Inc., der Host von boppin, verarbeitet jede Anfrage im Auftrag von boppin, auch deine IP-Adresse. Cloudflare sitzt in den USA und überträgt Daten dorthin auf Grundlage seiner Zertifizierung nach dem EU-U.S. Data Privacy Framework.",
    privacyRecipientsMusicApps: "Die Musik-Apps, die boppin nach Songs fragt, und MusicBrainz bekommen nur Songangaben und Songlinks, nie etwas über dich. Deezer bekommt außerdem die Wörter einer Songsuche, ohne etwas, das sagt, wer sie getippt hat.",
    privacyRecipientsLeaving: "Wenn du einen Link zu einer Musik-App öffnest, verlässt du boppin; dann gilt die Datenschutzerklärung dieser App.",
    privacyRightsHeading: "Deine Rechte",
    privacyRightsWhat: "Du hast das Recht auf Auskunft über die Daten, die boppin über dich hat, auf ihre Berichtigung, auf ihre Löschung, auf Einschränkung ihrer Verarbeitung, darauf, sie in einem übertragbaren Format zu bekommen, und das Recht, einer Verarbeitung aufgrund berechtigten Interesses zu widersprechen (Art. 15 bis 21 DSGVO). boppin speichert keine Namen oder Konten und kann deshalb vielleicht nicht erkennen, welche Daten dich betreffen, solange du nicht sagst, wonach es suchen soll (Art. 11 DSGVO).",
    privacyRightsHow: (values) => "Um sie zu nutzen oder um Daten über dich oder einen Bop löschen zu lassen, schreib an " + values.email + ".",
    privacyRightsComplain: "Du hast außerdem das Recht, dich bei einer Datenschutz-Aufsichtsbehörde zu beschweren (Art. 77 DSGVO).",
    privacyContactHeading: "Kontakt",
    privacyContactWhat: (values) => "Wenn du deine Rechte nutzen willst oder eine Frage zu boppin hast, schreib an " + values.email + ". Einen Fehler kannst du auch als Issue im " + values.tracker + " melden; dort ist alles öffentlich.",
    privacyTrackerLink: "öffentlichen Tracker von boppin",
    privacyTermsHeading: "Nutzungsbedingungen",
    privacyTermsWhat: (values) => "boppin ist kostenlos und wird so bereitgestellt, wie es ist: Ein Link, den es findet, kann falsch sein oder nicht mehr funktionieren. Wenn du boppin nutzt, stimmst du diesen Bedingungen zu, und weil boppin die YouTube API Services nutzt, stimmst du zu, an die " + values.youtubeTerms + " gebunden zu sein.",
    privacyYoutubeTermsLink: "Nutzungsbedingungen von YouTube",
    privacyChangesHeading: "Änderungen",
    privacyChangesWhat: "Diese Seite ändert sich, wenn boppin anfängt, etwas Neues zu speichern oder zu lesen. Das Datum oben sagt, wann sie sich zuletzt geändert hat.",
    supportTitle: "Hilfe",
    supportDescription: "Hilfe zu boppin, und wie du boppin erreichst.",
    supportShareSheetHeading: "boppin fehlt im Teilen-Menü",
    supportShareSheetWhat: "Viele Musik-Apps zeigen zuerst ein eigenes Teilen-Fenster: Tippe dort auf Mehr, dann auf boppin. Damit boppin auf dem iPhone vorne bleibt, tippe am Ende der Apps im Teilen-Menü auf Mehr, dann auf Bearbeiten, und füge boppin zu den Favoriten hinzu.",
    supportWrongSongHeading: "Ein Link öffnet den falschen Song oder gar keinen",
    supportWrongSongWhat: "Hat boppin einen Song in einer Musik-App nicht gefunden, sucht es erneut, wenn die Seite des Bops das nächste Mal geöffnet wird, frühestens einen Tag nach der letzten Suche. Öffnet ein Link den falschen Song, schreib boppin den kurzen Link des Bops und die Musik-App, in der er falsch ist.",
    supportWrongMusicAppHeading: "Links öffnen sich in der falschen Musik-App",
    supportWrongMusicAppWhat: "Geh in der boppin-App zu Einstellungen, dann „Links öffnen in“. Im Browser wähl auf boppin.de „Ändern“ neben „Links öffnen sich in“, oder unten auf der Seite eines Bops „… nicht mehr automatisch öffnen“.",
    supportContactHeading: "Kontakt",
    supportContactWhat: (values) => "Schreib an " + values.email + ", wenn du eine Frage zu boppin hast. Fehler und Ideen kannst du auch in " + values.tracker + " melden, wo alle sie lesen können.",
    supportTrackerLink: "boppins öffentlichem Tracker auf GitHub",
  },
};
