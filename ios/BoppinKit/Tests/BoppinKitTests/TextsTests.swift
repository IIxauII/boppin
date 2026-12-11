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

// The expected lines are boppin.de's notes under its Paste box (`suggestionsData` in ../website/src/suggestions.ts).
@Test(arguments: [
    (PasteBox.Note.finding, "Finding songs", "Songs werden gesucht"),
    (.noneFound, "No song found. Try other words, or paste a link.", "Kein Song gefunden. Versuch es mit anderen Wörtern oder füg einen Link ein."),
    (.keepTyping, "Keep typing: a song search needs 3 letters.", "Schreib weiter: Eine Songsuche braucht mindestens 3 Buchstaben."),
    (.emptyBox, "Paste a song link, or search for a song.", "Füg einen Songlink ein oder such nach einem Song."),
    (.refused(Refusal(code: "songSearchDown", canRetry: true)), "Song search isn't working right now. Try again in a minute, or paste a link.",
     "Die Songsuche geht gerade nicht. Versuch es in einer Minute noch mal oder füg einen Link ein."),
])
func theSongSearchNotesSayWhatBoppinDesSay(note: PasteBox.Note, english: String, german: String) {
    #expect(Texts.says(note, locale: Locale(identifier: "en_US")) == english)
    #expect(Texts.says(note, locale: Locale(identifier: "de_DE")) == german)
}

@Test func aSongSearchTheWorkerRefusedForTooFewLettersSaysKeepTyping() async throws {
    let refusal = Refusal(code: "songSearchShort", values: ["letters": "3"], canRetry: false)
    #expect(Texts.says(.refused(refusal), locale: Locale(identifier: "en_US")) == "Keep typing: a song search needs 3 letters.")
}

@Test(arguments: [
    ("en_US", "Open in Spotify", "Spotify search", "Cover of Whenever You Need Somebody", "Cover art for Never Gonna Give You Up"),
    ("de_DE", "In Spotify öffnen", "In Spotify suchen", "Cover von Whenever You Need Somebody", "Cover von Never Gonna Give You Up"),
])
func aMusicAppsRowAndTheCoverAreNamedWithTheirValuesInPlace(locale: String, openIn: String, searchIn: String, coverOf: String, coverArtFor: String) {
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

/// How to share names each action by its title in the share sheet, in bold, and says what it does.
@Test(arguments: [
    ("en_US", "Or from the actions", "Share boppin link", "Share boppin link does the same.",
     "Open in boppin", "Open in boppin shows the song in boppin."),
    ("de_DE", "Oder über die Aktionen", "boppin-Link teilen", "boppin-Link teilen macht dasselbe.",
     "In boppin öffnen", "In boppin öffnen zeigt den Song in boppin."),
])
func howToShareNamesTheActionsAsTheShareSheetDoes(
    locale: String, heading: String, shareLink: String, shareLinkLine: String, open: String, openLine: String
) {
    let locale = Locale(identifier: locale)
    var actions = Texts.howToShareActions
    actions.locale = locale
    #expect(String(localized: actions) == heading)
    for (line, name, said) in [
        (Texts.howToShareShareBoppinLink(locale: locale), shareLink, shareLinkLine),
        (Texts.howToShareOpenInBoppin(locale: locale), open, openLine),
    ] {
        #expect(String(line.characters) == said)
        let bold = line.runs.filter { $0.inlinePresentationIntent == .stronglyEmphasized }.map { String(line[$0.range].characters) }
        #expect(bold == [name])
    }
}

// The catalog the boppin app ships, up from BoppinKit/Tests/BoppinKitTests/ to its source.
@Test func howToShareSaysNothingAboutPinning() throws {
    let catalog = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent()
        .deletingLastPathComponent()
        .deletingLastPathComponent()
        .appending(path: "Sources/BoppinKit/Localizable.xcstrings")
    let file = try #require(try JSONSerialization.jsonObject(with: Data(contentsOf: catalog)) as? [String: Any])
    let strings = try #require(file["strings"] as? [String: Any])
    #expect(strings["howToShareActions"] != nil)
    #expect(strings["favoritesHeading"] == nil)
    #expect(strings["favoritesSteps"] == nil)
}
