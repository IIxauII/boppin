import BoppinKit
import Foundation
import Testing

private let link = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"

private actor Pasted {
    var texts: [String] = []
    func add(_ text: String) { texts.append(text) }
}

/// A Paste box whose pastes all end in the saved answer at `path`, counting what it sends.
@MainActor private func pasteBox(answering path: String, pasted: Pasted = Pasted()) throws -> PasteBox {
    let api = try Answers.api(answering: path)
    return PasteBox(
        makeBop: { text in
            await pasted.add(text)
            return await api.makeBop(from: text)
        },
        pause: .zero
    )
}

@MainActor @Test func aPastedLinkBopsAtOnceAndTheMakerLandsOnItsBopPage() async throws {
    let pasted = Pasted()
    let box = try pasteBox(answering: "bop/answers/saved/v1/bops/new-song.json", pasted: pasted)
    box.text = link
    await box.changed(from: "", to: link)
    let made = try await Answers.bop("bop/answers/saved/v1/bops/new-song.json")
    #expect(box.state == .made(made, looking: true))
    #expect(await pasted.texts == [link])
}

@MainActor @Test func aLinkTypedALetterAtATimeWaitsForReturn() async throws {
    let pasted = Pasted()
    let box = try pasteBox(answering: "bop/answers/saved/v1/bops/new-song.json", pasted: pasted)
    var typed = ""
    for letter in link {
        let old = typed
        typed.append(letter)
        box.text = typed
        await box.changed(from: old, to: typed)
    }
    #expect(box.state == .ready)
    await box.submit()
    let made = try await Answers.bop("bop/answers/saved/v1/bops/new-song.json")
    #expect(box.state == .made(made, looking: true))
    #expect(await pasted.texts == [link])
}

@MainActor @Test func returnOnAnEmptyBoxSendsNothing() async throws {
    let pasted = Pasted()
    let box = try pasteBox(answering: "bop/answers/saved/v1/bops/new-song.json", pasted: pasted)
    box.text = "   "
    await box.submit()
    #expect(box.state == .ready)
    #expect(await pasted.texts.isEmpty)
}

private struct LinkRowCases: Decodable {
    struct Case: Decodable {
        let text: String
        let arrived: String
        let then: String
    }

    let cases: [Case]
}

/// The rule cases boppin.de's Paste box is tested against: a pasted link or ISRC bops, a typed one gets its row,
/// anything else gets none.
@Test func whatArrivingTextDoesFollowsTheLinkRowRuleCases() throws {
    let file = Answers.libs.appending(path: "paste/cases/link-row.json")
    let cases = try JSONDecoder().decode(LinkRowCases.self, from: Data(contentsOf: file)).cases
    #expect(cases.count > 10)
    let then: [String: PasteBoxRules.OnArrival] = ["bop": .bop, "link row": .linkRow, "isrc row": .isrcRow, "no row": .noRow]
    for rule in cases {
        let arrived: PasteBoxRules.Arrived = rule.arrived == "pasted" ? .pasted : .typed
        #expect(PasteBoxRules.onArrival(rule.text, arrived: arrived) == then[rule.then], "\(rule.text), \(rule.arrived)")
    }
}

private struct SongSearchLetterCases: Decodable {
    struct Case: Decodable {
        let text: String
        let asks: String?
    }

    let cases: [Case]
}

/// The rule cases for when boppin.de's Paste box asks for Suggestions: from 3 letters, never for a link.
@Test func suggestionsAreAskedForAsTheSongSearchLetterRuleCasesSay() throws {
    let file = Answers.libs.appending(path: "paste/cases/song-search-letters.json")
    let cases = try JSONDecoder().decode(SongSearchLetterCases.self, from: Data(contentsOf: file)).cases
    #expect(cases.count > 5)
    for rule in cases {
        #expect(PasteBoxRules.songsAskedFor(rule.text) == rule.asks, "\(rule.text)")
    }
}

@Test(arguments: [
    ("", link, true),
    ("https://tidal.com/track/1", link, true),
    ("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQD", link, false),
    ("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQ", link, false),
    ("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC/", link, false),
    ("never", "never gonna", true),
    ("", "x", false),
])
func aPasteIsAnEditThatPutsInMoreThanOneCharacter(old: String, new: String, pasted: Bool) {
    #expect(PasteBoxRules.arrivedPasted(from: old, to: new) == pasted)
}

@MainActor @Test func aLinkPastedOverAnotherBopsAtOnce() async throws {
    let pasted = Pasted()
    let box = try pasteBox(answering: "bop/answers/saved/v1/bops/new-song.json", pasted: pasted)
    let old = "https://music.apple.com/de/album/x/1559885420?i=1559885421"
    box.text = link
    await box.changed(from: old, to: link)
    #expect(await pasted.texts == [link])
}

@MainActor @Test func aRefusalShowsUnderTheBoxAndGoesOnceTheBoxChanges() async throws {
    let box = try pasteBox(answering: "paste/answers/saved/v1/bops/not-a-source-music-app.json")
    box.text = "https://tidal.com/track/1"
    await box.changed(from: "", to: box.text)
    let refused = try await Answers.refusal("paste/answers/saved/v1/bops/not-a-source-music-app.json")
    #expect(box.state == .refused(refused))
    #expect(!box.canTryAgain)
    box.text = "https://tidal.com/track/"
    await box.changed(from: "https://tidal.com/track/1", to: box.text)
    #expect(box.state == .ready)
}

@MainActor @Test func tryAgainSendsTheSamePasteAgainWhereTheRefusalCanRetry() async throws {
    let pasted = Pasted()
    let box = try pasteBox(answering: "paste/answers/saved/v1/bops/music-app-not-answering.json", pasted: pasted)
    box.text = link
    await box.changed(from: "", to: link)
    #expect(box.canTryAgain)
    await box.tryAgain()
    #expect(await pasted.texts == [link, link])
}

@MainActor @Test func tryAgainIsOfferedExactlyForTheRefusalsThatCanRetry() async throws {
    var offered: [String] = []
    let files = try Answers.files(in: "paste/answers/saved/v1/bops") + ["paste/answers/by-hand/v1/unknown-code.json", "paste/answers/by-hand/v1/app-too-old.json"]
    for file in files {
        let box = try pasteBox(answering: file)
        box.text = link
        await box.submit()
        guard case .refused(let refusal) = box.state else { Issue.record("\(file) didn't refuse"); continue }
        if box.canTryAgain { offered.append(refusal.code) }
    }
    #expect(offered.sorted() == ["aCodeNoAppKnows", "lookFailed", "musicAppNotAnswering"])
}

@MainActor @Test func tryAgainWhereTheRefusalCantRetrySendsNothing() async throws {
    let pasted = Pasted()
    let box = try pasteBox(answering: "paste/answers/saved/v1/bops/not-a-song.json", pasted: pasted)
    box.text = link
    await box.submit()
    await box.tryAgain()
    #expect(await pasted.texts == [link])
}

@MainActor @Test func backFromTheBopPageTheBoxIsEmptyAndReady() async throws {
    let box = try pasteBox(answering: "bop/answers/saved/v1/bops/new-song.json")
    box.text = link
    await box.submit()
    box.leftBopPage()
    #expect(box.text == "")
    #expect(box.state == .ready)
}
