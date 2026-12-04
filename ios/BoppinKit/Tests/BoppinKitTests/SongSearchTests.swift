import BoppinKit
import Foundation
import Testing

private actor Calls {
    var texts: [String] = []
    func add(_ text: String) { texts.append(text) }
}

/// A Paste box with no pause before asking, whose Suggestions are the saved answer `suggestions/<file>` and whose
/// pastes all make the new song's bop, counting the words it asks for and the texts it pastes.
@MainActor private func songSearch(suggesting file: String, asked: Calls = Calls(), pasted: Calls = Calls()) throws -> PasteBox {
    let bops = try Answers.api(answering: "bop/answers/saved/v1/bops/new-song.json")
    let suggestions = try Answers.api(answering: "paste/answers/saved/v1/suggestions/\(file)")
    return PasteBox(
        makeBop: { text in
            await pasted.add(text)
            return await bops.makeBop(from: text)
        },
        suggest: { words in
            await asked.add(words)
            return await suggestions.suggestions(for: words)
        },
        pause: .zero
    )
}

@MainActor private func type(_ text: String, into box: PasteBox) async {
    for letter in text {
        let old = box.text
        box.text.append(letter)
        await box.changed(from: old, to: box.text)
    }
}

@MainActor @Test func typedWordsGetUpToFiveSuggestionsAskedForFromThreeLetters() async throws {
    let asked = Calls()
    let box = try songSearch(suggesting: "words.json", asked: asked)
    await type("blinding", into: box)
    #expect(await asked.texts == ["bli", "blin", "blind", "blindi", "blindin", "blinding"])
    guard case .songs(let songs) = box.panel else { Issue.record("no Suggestions: \(box.panel)"); return }
    #expect(songs.map(\.artist) == ["The Weeknd", "Emily Dawn", "Tebey", "Victoria Voss", "Loi"])
    #expect(box.state == .ready)
}

@MainActor @Test func pickingASuggestionPastesItsLinkAndLandsOnTheMakersBopPage() async throws {
    let pasted = Calls()
    let box = try songSearch(suggesting: "words.json", pasted: pasted)
    await type("blinding", into: box)
    guard case .songs(let songs) = box.panel else { Issue.record("no Suggestions: \(box.panel)"); return }
    await box.pick(songs[0].link)
    let made = try await Answers.bop("bop/answers/saved/v1/bops/new-song.json")
    #expect(box.state == .made(made, looking: true))
    #expect(box.panel == .none)
    #expect(await pasted.texts == ["https://www.deezer.com/track/908604612"])
}

@MainActor @Test func pastedWordsAreAskedForAsTypedOnesAre() async throws {
    let asked = Calls()
    let box = try songSearch(suggesting: "words.json", asked: asked)
    box.text = "blinding lights"
    await box.changed(from: "", to: box.text)
    #expect(await asked.texts == ["blinding lights"])
    #expect(box.state == .ready)
}

@MainActor @Test func wordsNoSongIsFoundForSayNoneFound() async throws {
    let box = try songSearch(suggesting: "none-found.json")
    await type("qqqqzzz", into: box)
    #expect(box.panel == .note(.noneFound))
}

// Until the box holds a link, its start is words and is asked for, as on boppin.de.
@MainActor @Test func aTypedLinkGetsTheBopThisLinkRowAndPickingItLandsOnTheBopPage() async throws {
    let link = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
    let (asked, pasted) = (Calls(), Calls())
    let box = try songSearch(suggesting: "words.json", asked: asked, pasted: pasted)
    await type(link, into: box)
    #expect(box.panel == .linkRow(link, isrc: false))
    #expect(box.state == .ready)
    #expect(await asked.texts.last == "https://")
    await box.pick(link)
    #expect(box.state == .made(try await Answers.bop("bop/answers/saved/v1/bops/new-song.json"), looking: true))
    #expect(await pasted.texts == [link])
}

@MainActor @Test func aPastedLinkGetsNoRowAndBopsAtOnce() async throws {
    let link = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
    let pasted = Calls()
    let box = try songSearch(suggesting: "words.json", pasted: pasted)
    box.text = link
    await box.changed(from: "", to: link)
    #expect(box.panel == .none)
    #expect(box.state.made != nil)
    #expect(await pasted.texts == [link])
}

@MainActor @Test func aTypedIsrcGetsTheBopThisIsrcRow() async throws {
    let box = try songSearch(suggesting: "words.json")
    await type("USUG11904206", into: box)
    #expect(box.panel == .linkRow("USUG11904206", isrc: true))
}

@MainActor @Test func wordsTheWorkerReadsAsALinkOrAnIsrcGetItsRow() async throws {
    let link = try songSearch(suggesting: "link.json")
    await type("deezer.com/track/908604612", into: link)
    #expect(link.panel == .linkRow("deezer.com/track/908604612", isrc: false))
    let isrc = try songSearch(suggesting: "isrc.json")
    await type("isrc usug", into: isrc)
    #expect(isrc.panel == .linkRow("isrc usug", isrc: true))
}

@MainActor @Test func returnOnAnEmptyBoxOrTooFewLettersSaysWhatTheBoxNeedsAndSendsNothing() async throws {
    let (asked, pasted) = (Calls(), Calls())
    let box = try songSearch(suggesting: "words.json", asked: asked, pasted: pasted)
    await box.submit()
    #expect(box.panel == .note(.emptyBox))
    await type("bl", into: box)
    await box.submit()
    #expect(box.panel == .note(.keepTyping))
    #expect(await asked.texts.isEmpty)
    #expect(await pasted.texts.isEmpty)
}

@MainActor @Test func returnOnWordsAsksForThemAtOnceAndNeverPastesThem() async throws {
    let (asked, pasted) = (Calls(), Calls())
    let box = try songSearch(suggesting: "words.json", asked: asked, pasted: pasted)
    box.text = "blinding"
    await box.submit()
    guard case .songs = box.panel else { Issue.record("no Suggestions: \(box.panel)"); return }
    await box.submit()
    #expect(await asked.texts == ["blinding"])
    #expect(await pasted.texts.isEmpty)
}

@MainActor @Test func aRefusedSongSearchSaysWhy() async throws {
    let box = try songSearch(suggesting: "visitor-limit.json")
    await type("blinding", into: box)
    #expect(box.panel == .note(.refused(Refusal(code: "songSearchLimit", canRetry: true))))
}

@MainActor @Test func theSuggestionsGoOnceTheBoxHoldsTooFewLetters() async throws {
    let box = try songSearch(suggesting: "words.json")
    await type("bli", into: box)
    box.text = "bl"
    await box.changed(from: "bli", to: "bl")
    #expect(box.panel == .none)
}

@MainActor @Test func deletingBackToWordsAlreadyAnsweredStopsAskingForTheLongerOnes() async throws {
    let words = try Answers.api(answering: "paste/answers/saved/v1/suggestions/words.json")
    let (askedLonger, asking) = AsyncStream.makeStream(of: Void.self)
    let box = PasteBox(
        makeBop: { _ in .refused(.noConnection) },
        suggest: { text in
            guard text == "blindi" else { return await words.suggestions(for: text) }
            asking.yield()
            try? await Task.sleep(for: .seconds(5))
            return .songs([])
        },
        pause: .zero
    )
    await type("blind", into: box)
    let longer = Task {
        box.text = "blindi"
        await box.changed(from: "blind", to: "blindi")
    }
    var asked = askedLonger.makeAsyncIterator()
    _ = await asked.next()
    box.text = "blind"
    await box.changed(from: "blindi", to: "blind")
    await longer.value
    guard case .songs(let songs) = box.panel else { Issue.record("not the Suggestions for the box's words: \(box.panel)"); return }
    #expect(songs.count == 5)
}

@MainActor @Test func backFromTheBopPageNoSuggestionsShow() async throws {
    let box = try songSearch(suggesting: "words.json")
    await type("blinding", into: box)
    guard case .songs(let songs) = box.panel else { Issue.record("no Suggestions: \(box.panel)"); return }
    await box.pick(songs[0].link)
    box.leftBopPage()
    #expect(box.panel == .none)
    #expect(box.text == "")
}
