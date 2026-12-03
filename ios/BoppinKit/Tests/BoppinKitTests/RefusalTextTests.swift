import BoppinKit
import Foundation
import Testing

private let english = Locale(identifier: "en_US")
private let german = Locale(identifier: "de_DE")

// The expected lines are the Worker's own for boppin.de (`refusalText` in ../worker/src/refusal-text.ts), for the
// same refusals, so the app and the site say the same.
@Test func aRefusalSaysItsTextWithItsValuesThenWhatToPasteInstead() async throws {
    let refusal = try await Answers.refusal("paste/answers/saved/v1/bops/not-a-source-music-app.json")
    #expect(Texts.says(refusal, locale: english) == "Tidal links can't be converted yet. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.")
    #expect(Texts.says(refusal, locale: german) == "Links von Tidal lassen sich noch nicht umwandeln. Füg einen Songlink von Spotify, Apple Music, Deezer, Audiomack, QQ Music oder Bandcamp ein.")
}

@Test func anEmptyPasteBoxSaysToPasteASongLinkOrSearch() async throws {
    let refusal = try await Answers.refusal("paste/answers/saved/v1/bops/empty-paste-box.json")
    #expect(Texts.says(refusal, locale: english) == "Nothing to convert yet. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link, or search for a song.")
    #expect(Texts.says(refusal, locale: german) == "Noch nichts zum Umwandeln. Füg einen Songlink von Spotify, Apple Music, Deezer, Audiomack, QQ Music oder Bandcamp ein oder such nach einem Song.")
}

@Test func anIsrcNotFoundNamesTheIsrc() async throws {
    let refusal = try await Answers.refusal("paste/answers/saved/v1/bops/isrc-not-found.json")
    #expect(Texts.says(refusal, locale: english) == "boppin couldn't find a song with the ISRC USXXX2600001. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.")
    #expect(Texts.says(refusal, locale: german) == "boppin hat keinen Song mit der ISRC USXXX2600001 gefunden. Füg einen Songlink von Spotify, Apple Music, Deezer, Audiomack, QQ Music oder Bandcamp ein.")
}

@Test func aHintThatStartsWithAVowelTakesAnInEnglish() {
    let one = Refusal(code: "notALink", canRetry: false, pasteInstead: .init(kind: "songLink", musicApps: [.init(id: "apple", name: "Apple Music")]))
    #expect(Texts.says(one, locale: english) == "That doesn't look like a link. Paste an Apple Music song link.")
    #expect(Texts.says(one, locale: german) == "Das sieht nicht nach einem Link aus. Füg einen Songlink von Apple Music ein.")
    let two = Refusal(code: "emptyPasteBox", canRetry: false, pasteInstead: .init(kind: "songLinkOrSong", musicApps: [.init(id: "apple", name: "Apple Music"), .init(id: "spotify", name: "Spotify")]))
    #expect(Texts.says(two, locale: english) == "Nothing to convert yet. Paste an Apple Music or Spotify song link, or search for a song.")
    #expect(Texts.says(two, locale: german) == "Noch nichts zum Umwandeln. Füg einen Songlink von Apple Music oder Spotify ein oder such nach einem Song.")
}

@Test func aRefusalWithoutAHintSaysItsTextAlone() async throws {
    let refusal = try await Answers.refusal("paste/answers/saved/v1/bops/music-app-not-answering.json")
    #expect(Texts.says(refusal, locale: english) == "A music service isn't answering right now. Try again in a minute.")
}

@Test func everySavedRefusalHasItsOwnText() async throws {
    let generic = Texts.says(Refusal(code: "aCodeNoAppKnows", canRetry: false), locale: english)
    for file in try Answers.files(in: "paste/answers/saved/v1/bops") {
        let refusal = try await Answers.refusal(file)
        for locale in [english, german] {
            let said = Texts.says(refusal, locale: locale)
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

@Test func aKnownCodeMissingAValueItsTextNeedsSaysTheGenericText() {
    let refusal = Refusal(code: "notASourceMusicApp", canRetry: false)
    #expect(Texts.says(refusal, locale: english) == "boppin can't answer that. Updating boppin may help.")
}

@Test func updateBoppinSaysSo() async throws {
    let refusal = try await Answers.refusal("paste/answers/by-hand/v1/app-too-old.json")
    #expect(Texts.says(refusal, locale: english) == "This version of boppin no longer works. Update boppin to keep using it.")
}

@Test func noConnectionSaysToCheckTheConnection() {
    #expect(Texts.says(.noConnection, locale: english) == "No connection. Check that you're online, then try again.")
    #expect(Texts.says(.noConnection, locale: german) == "Keine Verbindung. Prüf, ob du online bist, und versuch es noch mal.")
}
