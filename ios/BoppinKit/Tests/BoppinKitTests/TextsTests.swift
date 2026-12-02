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
