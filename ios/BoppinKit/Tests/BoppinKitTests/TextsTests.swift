import BoppinKit
import Foundation
import Testing

@Test(arguments: [
    ("de_DE", "Füg einen Link ein oder such einen Song"),
    ("de_AT", "Füg einen Link ein oder such einen Song"),
    ("en_US", "Paste a link or type a song"),
    ("fr_FR", "Paste a link or type a song"),
])
func aTextIsGermanForAGermanLocaleAndEnglishForAnyOther(locale: String, expected: String) {
    var text = Texts.pasteBoxPlaceholder
    text.locale = Locale(identifier: locale)
    #expect(String(localized: text) == expected)
}
