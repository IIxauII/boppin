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
