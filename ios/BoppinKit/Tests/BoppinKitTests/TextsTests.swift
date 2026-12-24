import BoppinKit
import Foundation
import Testing

@Test(arguments: [
    ("de_DE", "Link einfügen oder suchen"),
    ("de_AT", "Link einfügen oder suchen"),
    ("en_US", "Paste a link or search"),
    ("fr_FR", "Paste a link or search"),
])
func aTextIsGermanForAGermanLocaleAndEnglishForAnyOther(locale: String, expected: String) {
    var text = Texts.pasteBoxPlaceholder
    text.locale = Locale(identifier: locale)
    #expect(String(localized: text) == expected)
}

@Test(arguments: [
    (PasteBox.Note.finding, "Finding songs", "Songs werden gesucht"),
    (
        .noneFound, "No song found. Try other words, or paste a link.",
        "Kein Song gefunden. Versuch es mit anderen Wörtern oder füg einen Link ein."
    ),
    (
        .keepTyping, "Keep typing: a song search needs 3 letters.",
        "Schreib weiter: Eine Songsuche braucht mindestens 3 Buchstaben."
    ),
    (.emptyBox, "Paste a song link, or search for a song.", "Füg einen Songlink ein oder such nach einem Song."),
    (
        .refused(Refusal(code: "songSearchDown", canRetry: true)),
        "Song search isn't working right now. Try again in a minute, or paste a link.",
        "Die Songsuche geht gerade nicht. Versuch es in einer Minute noch mal oder füg einen Link ein."
    ),
])
func theSongSearchNotesSayWhatBoppinDesSay(note: PasteBox.Note, english: String, german: String) {
    #expect(Texts.says(note, locale: Locale(identifier: "en_US")) == english)
    #expect(Texts.says(note, locale: Locale(identifier: "de_DE")) == german)
}

@Test func aSongSearchTheWorkerRefusedForTooFewLettersSaysKeepTyping() async throws {
    let refusal = Refusal(code: "songSearchShort", values: ["letters": "3"], canRetry: false)
    #expect(
        Texts.says(.refused(refusal), locale: Locale(identifier: "en_US"))
            == "Keep typing: a song search needs 3 letters.")
}

@Test(arguments: [
    (
        "en_US", "Open in Spotify", "Spotify search", "Cover of Whenever You Need Somebody",
        "Cover art for Never Gonna Give You Up"
    ),
    (
        "de_DE", "In Spotify öffnen", "In Spotify suchen", "Cover von Whenever You Need Somebody",
        "Cover von Never Gonna Give You Up"
    ),
])
func aMusicAppsRowAndTheCoverAreNamedWithTheirValuesInPlace(
    locale: String, openIn: String, searchIn: String, coverOf: String, coverArtFor: String
) {
    let locale = Locale(identifier: locale)
    #expect(Texts.openIn("Spotify", locale: locale) == openIn)
    #expect(Texts.searchIn("Spotify", locale: locale) == searchIn)
    #expect(Texts.coverOf(album: "Whenever You Need Somebody", locale: locale) == coverOf)
    #expect(Texts.coverArtFor(song: "Never Gonna Give You Up", locale: locale) == coverArtFor)
}

@Test(arguments: [("en_US", "Go straight to Deezer next time?"), ("de_DE", "Nächstes Mal direkt zu Deezer?")])
func nextTimeNamesTheMusicApp(locale: String, asked: String) {
    #expect(Texts.nextTimeQuestion("Deezer", locale: Locale(identifier: locale)) == asked)
}

@Test(arguments: [("en_US", "Opening in Deezer"), ("de_DE", "Wird in Deezer geöffnet")])
func openingAClaimedLinkNamesTheSavedMusicApp(locale: String, said: String) {
    #expect(Texts.openingIn("Deezer", locale: Locale(identifier: locale)) == said)
}

@Test(arguments: [("en_US", "boppin is taking a while."), ("de_DE", "boppin braucht gerade etwas länger.")])
func boppinTakingAWhileIsInTheDevicesLanguage(locale: String, expected: String) {
    var text = Texts.boppinTakingAWhile
    text.locale = Locale(identifier: locale)
    #expect(String(localized: text) == expected)
}

@Test(arguments: [
    (
        "en_US", "Share boppin link", "Open in boppin", "Share a song, then tap boppin.", "Don't see boppin? Tap More.",
        "The share sheet, with boppin in the row of apps, and Share boppin link, Open in boppin and Open in my music app in the list of actions."
    ),
    (
        "de_DE", "boppin-Link teilen", "In boppin öffnen", "Teile einen Song und tippe auf boppin.",
        "Kein boppin zu sehen? Tippe auf Mehr.",
        "Das Teilen-Menü, mit boppin in der Reihe der Apps und boppin-Link teilen, In boppin öffnen und In meiner Musik-App öffnen in der Liste der Aktionen."
    ),
])
func howToShareIsInTheDevicesLanguage(
    locale: String, shareLink: String, open: String, line: String, more: String, picture: String
) {
    let locale = Locale(identifier: locale)
    #expect(Texts.howToSharePicture(locale: locale) == picture)
    for (text, said) in [
        (Texts.shareBoppinLinkTitle, shareLink), (Texts.openInBoppinTitle, open), (Texts.howToShareLine, line),
        (Texts.howToShareMore, more),
    ] {
        var text = text
        text.locale = locale
        #expect(String(localized: text) == said)
    }
}

@Test(arguments: [
    (
        "en_US", "Links from other music apps", ["Off", "On"],
        "Tap a song link from a music app you don't have, and the song opens in Deezer.",
        "Pick a music app under “Open links in” first."
    ),
    (
        "de_DE", "Links aus anderen Musik-Apps", ["Aus", "An"],
        "Tippe auf einen Songlink aus einer Musik-App, die du nicht hast, und der Song öffnet sich in Deezer.",
        "Wähl zuerst unter „Links öffnen in“ eine Musik-App."
    ),
])
func linksFromOtherMusicAppsAreInTheDevicesLanguage(
    locale: String, title: String, states: [String], what: String, whatWithNoneSaved: String
) {
    let locale = Locale(identifier: locale)
    let said = [Texts.catchingTitle, Texts.catching(isOn: false), Texts.catching(isOn: true)].map { text in
        var text = text
        text.locale = locale
        return String(localized: text)
    }
    #expect(said == [title] + states)
    #expect(Texts.catchingWhat(openingIn: MusicApp(id: "deezer", name: "Deezer"), locale: locale) == what)
    #expect(Texts.catchingWhat(openingIn: nil, locale: locale) == whatWithNoneSaved)
}

@Test(arguments: [
    (
        "en_US", "Were you sent it? Tap Open in my music app. Or set it up once: Links from other music apps.",
        "Links from other music apps"
    ),
    (
        "de_DE",
        "Wurde er dir geschickt? Tippe auf In meiner Musik-App öffnen. Oder richte es einmal ein: Links aus anderen Musik-Apps.",
        "Links aus anderen Musik-Apps"
    ),
])
func howToShareLeadsAPersonWhoWasSentASongToTheSetupPage(locale: String, said: String, link: String) {
    let locale = Locale(identifier: locale)
    let setupPage = URL(string: "boppin:setup")!
    let leading = Texts.howToShareSentASong(leadingTo: setupPage, locale: locale)
    #expect(String(leading.characters) == said)
    let linked = leading.runs.filter { $0.link != nil }
    #expect(linked.map(\.link) == [setupPage])
    #expect(linked.map { String(leading[$0.range].characters) } == [link])

    let plain = Texts.howToShareSentASong(leadingTo: nil, locale: locale)
    #expect(String(plain.characters) == said)
    #expect(plain.runs.allSatisfy { $0.link == nil })
}

@Test(arguments: [
    (
        "en_US",
        [
            "Sent a song from another music app?", "Open in my music app",
            "Share the song you were sent, then tap this. It opens in Deezer.", "Links from other music apps",
            "Tap a song link, and it opens in Deezer by itself. For music apps you don't have.", "Set up",
        ]
    ),
    (
        "de_DE",
        [
            "Einen Song aus einer anderen Musik-App bekommen?", "In meiner Musik-App öffnen",
            "Teile den Song, den du bekommen hast, und tippe hierauf. Er öffnet sich in Deezer.",
            "Links aus anderen Musik-Apps",
            "Tippe auf einen Songlink, und er öffnet sich von selbst in Deezer. Für Musik-Apps, die du nicht hast.",
            "Einrichten",
        ]
    ),
])
func slide3NamesBothWaysToOpenASongInTheMusicAppPickedOnSlide2(locale: String, said: [String]) {
    let locale = Locale(identifier: locale)
    func words(_ text: LocalizedStringResource) -> String {
        var text = text
        text.locale = locale
        return String(localized: text)
    }
    #expect(
        [
            words(Texts.sentASongTitle), words(Texts.openInMyMusicAppTitle),
            Texts.sentASongShareIt(openingIn: "Deezer", locale: locale), words(Texts.catchingTitle),
            Texts.sentASongTapTheLink(openingIn: "Deezer", locale: locale), words(Texts.setUp),
        ] == said)
}

@Test func howToShareHoldsNoStepsAndNothingAboutPinning() throws {
    let catalog = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent()
        .deletingLastPathComponent()
        .deletingLastPathComponent()
        .appending(path: "Sources/BoppinKit/Localizable.xcstrings")
    let file = try #require(try JSONSerialization.jsonObject(with: Data(contentsOf: catalog)) as? [String: Any])
    let strings = try #require(file["strings"] as? [String: Any])
    for gone in [
        "favoritesHeading", "favoritesSteps", "howToShareTapShare", "howToShareTapMore", "howToShareTapBoppin",
    ] {
        #expect(strings[gone] == nil, "\(gone) is still in the boppin app's texts")
    }
}
