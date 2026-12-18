import BoppinKit
import Foundation
import Testing

private let english = Locale(identifier: "en_US")
private let german = Locale(identifier: "de_DE")

@MainActor @Test func aRefusalSaysWhatTheRefusalSentenceRuleCasesSay() async throws {
    let cases = try Answers.ruleCaseObjects("paste/cases/refusal-sentences.json")
    #expect(cases.count > 20)
    let link = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
    for rule in cases {
        let api = Answers.api(status: 422, body: try JSONSerialization.data(withJSONObject: ["refusal": rule]))
        let canRetry = try #require(rule["canRetry"] as? Bool)
        let place = try #require(rule["on"] as? String)
        let name = "\(rule["code"] ?? "no code") on \(place)"
        for (language, locale) in [("en", english), ("de", german)] {
            let sentence = try #require(rule[language] as? String)
            switch place {
            case "the Paste box":
                let box = PasteBox(api: api)
                await box.pick(link)
                let shown = try #require(box.state.refusal, "\(name)")
                #expect(Texts.says(shown, locale: locale) == sentence, "\(name)")
                #expect(box.canTryAgain == canRetry, "\(name)")
                let told = try #require(box.told.last, "\(name)")
                #expect(Texts.spoken(told, locale: locale) == sentence, "\(name), told")
            case "the Share card":
                let card = ShareCard(api: api)
                await card.bop(link)
                #expect(card.words(locale: locale) == sentence, "\(name)")
                #expect(card.canTryAgain == canRetry, "\(name)")
                let told = try #require(card.told.last, "\(name)")
                #expect(Texts.spoken(told, locale: locale) == sentence, "\(name), told")
            default:
                Issue.record("no way to show a refusal on \(place)")
            }
        }
    }
}

// This boppin app never sends a paste that is too long, so it has no text for pasteTooLong.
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
    #expect(
        Texts.says(refusal, locale: german)
            == "Darauf kann boppin nicht antworten. Ein Update von boppin hilft vielleicht.")
}

@Test func updateBoppinSaysSo() async throws {
    let refusal = try await Answers.refusal("paste/answers/by-hand/v1/app-too-old.json")
    #expect(
        Texts.says(refusal, locale: english)
            == "This version of boppin no longer works. Update boppin to keep using it.")
}
