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
