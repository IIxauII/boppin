import BoppinKit
import Foundation
import Testing

private let english = Locale(identifier: "en_US")
private let german = Locale(identifier: "de_DE")

private struct RefusalSentenceCases: Decodable {
    struct Case: Decodable {
        let builds: [String]
        let code: String
        let values: [String: String]
        let pasteInstead: Refusal.PasteInstead?
        let on: String
        let en: String
        let de: String
    }

    let cases: [Case]
}

/// The rule cases for what a refusal says, the Worker's own sentences for boppin.de among them: under the Paste box
/// with what to paste instead, on the Share card without it.
@Test func aRefusalSaysWhatTheRefusalSentenceRuleCasesSay() throws {
    let file = Answers.libs.appending(path: "paste/cases/refusal-sentences.json")
    let cases = try JSONDecoder().decode(RefusalSentenceCases.self, from: Data(contentsOf: file)).cases.filter { $0.builds.contains("ios") }
    #expect(cases.count > 20)
    let withHint = ["the Paste box": true, "the Share card": false]
    for rule in cases {
        let refusal = Refusal(code: rule.code, values: rule.values, canRetry: false, pasteInstead: rule.pasteInstead)
        let hint = try #require(withHint[rule.on], "\(rule.on)")
        #expect(Texts.says(refusal, locale: english, withHint: hint) == rule.en, "\(rule.code) on \(rule.on)")
        #expect(Texts.says(refusal, locale: german, withHint: hint) == rule.de, "\(rule.code) on \(rule.on)")
    }
}

// pasteTooLong's saved answer is the one an installed boppin app may still read: this one never sends a longer paste,
// so it has no text for it.
@Test func everySavedRefusalButPasteTooLongHasItsOwnText() async throws {
    for file in try Answers.files(in: "paste/answers/saved/v1/bops") {
        let refusal = try await Answers.refusal(file)
        for locale in [english, german] {
            let said = Texts.says(refusal, locale: locale)
            let generic = Texts.says(Refusal(code: "aCodeNoAppKnows", canRetry: false), locale: locale)
            if refusal.code == "pasteTooLong" {
                #expect(said == generic, "\(file) says \(said)")
                continue
            }
            #expect(said != generic, "\(file) says the generic text")
            #expect(!said.contains("%"), "\(file) says \(said)")
            #expect(!said.contains(refusal.code), "\(file) says its code")
        }
    }
}

@Test func aCodeNoBoppinAppKnowsSaysTheOneGenericTextWithoutAHint() async throws {
    let refusal = try await Answers.refusal("paste/answers/by-hand/v1/unknown-code.json")
    #expect(Texts.says(refusal, locale: english) == "boppin can't answer that. Updating boppin may help.")
    #expect(Texts.says(refusal, locale: german) == "Darauf kann boppin nicht antworten. Ein Update von boppin hilft vielleicht.")
}

@Test func updateBoppinSaysSo() async throws {
    let refusal = try await Answers.refusal("paste/answers/by-hand/v1/app-too-old.json")
    #expect(Texts.says(refusal, locale: english) == "This version of boppin no longer works. Update boppin to keep using it.")
}

@Test func noConnectionSaysToCheckTheConnection() {
    #expect(Texts.says(.noConnection, locale: english) == "No connection. Check that you're online, then try again.")
    #expect(Texts.says(.noConnection, locale: german) == "Keine Verbindung. Prüf, ob du online bist, und versuch es noch mal.")
}
