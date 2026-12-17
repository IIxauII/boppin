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

private struct LinkRowCase: Decodable {
    let text: String
    let arrived: String
    let then: String
}

/// The rule cases boppin.de's Paste box is tested against: a pasted link or ISRC bops, a typed one gets its row,
/// anything else gets none.
@Test func whatArrivingTextDoesFollowsTheLinkRowRuleCases() throws {
    let cases: [LinkRowCase] = try Answers.ruleCases("paste/cases/link-row.json")
    #expect(cases.count > 10)
    let then: [String: PasteBoxRules.OnArrival] = ["bop": .bop, "link row": .linkRow, "isrc row": .isrcRow, "no row": .noRow]
    for rule in cases {
        let arrived: PasteBoxRules.Arrived = rule.arrived == "pasted" ? .pasted : .typed
        #expect(PasteBoxRules.onArrival(rule.text, arrived: arrived) == then[rule.then], "\(rule.text), \(rule.arrived)")
    }
}

private struct SongSearchLetterCase: Decodable {
    let text: String
    let asks: String?
}

/// The rule cases for when boppin.de's Paste box asks for Suggestions: from 3 letters, never for a link.
@Test func suggestionsAreAskedForAsTheSongSearchLetterRuleCasesSay() throws {
    let cases: [SongSearchLetterCase] = try Answers.ruleCases("paste/cases/song-search-letters.json")
    #expect(cases.count > 5)
    for rule in cases {
        #expect(PasteBoxRules.songsAskedFor(rule.text) == rule.asks, "\(rule.text)")
    }
}

private struct TypedOrPastedCase: Decodable {
    let before: String
    let after: String
    let arrived: String
}

/// A paste is an edit that puts in more than one character, as the rule cases the Android boppin app follows too say.
@Test func howTextArrivedFollowsTheTypedOrPastedRuleCases() throws {
    let cases: [TypedOrPastedCase] = try Answers.ruleCases("paste/cases/typed-or-pasted.json")
    #expect(cases.count > 5)
    for rule in cases {
        #expect(PasteBoxRules.arrivedPasted(from: rule.before, to: rule.after) == (rule.arrived == "pasted"), "\(rule.before) to \(rule.after)")
    }
}

/// Text longer than the longest paste stays in the box and nothing happens: no wait, no Suggestions, no note.
@MainActor @Test func pastedAndTypedTextFollowsTheLongestPastesRuleCases() async throws {
    let cases = try longestPasteCases(via: "paste") + longestPasteCases(via: "typing")
    #expect(cases.count >= 5)
    for rule in cases {
        let (pasted, asked) = (Pasted(), Pasted())
        let bops = try Answers.api(answering: "bop/answers/saved/v1/bops/new-song.json")
        let box = PasteBox(
            makeBop: { text in
                await pasted.add(text)
                return await bops.makeBop(from: text)
            },
            suggest: { words in
                await asked.add(words)
                return .songs([])
            },
            pause: .zero
        )
        let text = rule.padded
        box.text = text
        await box.changed(from: rule.via == "paste" ? "" : String(text.dropLast()), to: text)
        let (bopped, searched) = (await pasted.texts, await asked.texts)
        let did = !bopped.isEmpty ? "a wait" : !searched.isEmpty ? "Suggestions asked for" : "nothing"
        #expect(did == rule.then, "\(rule.via), \(text.utf16.count) code units")
        if rule.then == "nothing" {
            #expect(box.text == text)
            #expect(box.state == .ready)
            #expect(box.panel == .none)
            await box.submit()
            #expect(await pasted.texts.isEmpty, "Return on \(text.utf16.count) code units")
            #expect(await asked.texts.isEmpty, "Return on \(text.utf16.count) code units")
        }
    }
}

@Test func theLongestPasteIsTheOneLimitOfTheBoxAndOpenInBoppin() {
    let longest = String(repeating: "x", count: PasteBoxRules.longestPaste)
    #expect(PasteAddress(text: longest) != nil)
    #expect(PasteAddress(text: longest + "x") == nil)
    // Counted in UTF-16 code units: an emoji is two.
    #expect(!PasteBoxRules.fits(String(repeating: "x", count: PasteBoxRules.longestPaste - 1) + "🎵"))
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

@MainActor @Test func theClearButtonShowsOnceTheBoxHoldsTextAndEmptiesItAndTheNote() async throws {
    let box = try pasteBox(answering: "paste/answers/saved/v1/bops/not-a-song.json")
    #expect(!box.showsClearButton)
    box.text = "never gonna"
    await box.changed(from: "never gonn", to: box.text)
    #expect(box.showsClearButton)
    box.clear()
    #expect(box.text == "")
    #expect(!box.showsClearButton)
    #expect(box.panel == .none)

    box.text = link
    await box.changed(from: "", to: link)
    #expect(box.state.refusal != nil)
    #expect(box.showsClearButton)
    box.clear()
    #expect(box.state == .ready)
    #expect(box.text == "")
}

@MainActor @Test func theClearButtonHidesDuringAWaitAndOnTheBopPage() async throws {
    let held = Held()
    let bops = try Answers.api(answering: "bop/answers/saved/v1/bops/new-song.json")
    let box = PasteBox(makeBop: { text in
        await held.hold()
        return await bops.makeBop(from: text)
    }, pause: .zero)
    box.text = link
    let wait = Task { await box.changed(from: "", to: link) }
    await held.holding()
    #expect(box.state == .bopping)
    #expect(!box.showsClearButton)
    box.clear()
    #expect(box.text == link)
    await held.release()
    await wait.value
    #expect(box.state.landed)
    #expect(!box.showsClearButton)
}

@MainActor @Test func thePasteBoxStaysGreyedFromTheBopsComingUntilTheBopPageCoversIt() async throws {
    let box = try pasteBox(answering: "bop/answers/saved/v1/bops/new-song.json")
    #expect(!box.waitingInSight)
    for time in ["the first paste", "the next one"] {
        box.text = link
        await box.submit()
        #expect(box.state.landed)
        #expect(box.waitingInSight, "\(time) landed")
        #expect(!box.underBopPage, "\(time) landed")
        box.coveredByBopPage()
        #expect(!box.waitingInSight, "\(time)'s Bop page is over the first screen")
        #expect(box.underBopPage, "\(time)'s Bop page is over the first screen")
        box.leftBopPage()
        #expect(!box.waitingInSight, "back from \(time)'s Bop page")
    }
}

@MainActor @Test func aPickedSuggestionsCoverStaysTheRecordsLabelUntilTheBopPage() async throws {
    let cover = URL(string: "https://cdn-images.dzcdn.net/images/cover/pick/250x250.jpg")!
    let box = try pasteBox(answering: "bop/answers/saved/v1/bops/new-song.json")
    await box.pick(link, cover: cover)
    #expect(box.state.landed)
    #expect(box.label == cover)
}

@MainActor @Test func backFromTheBopPageTheBoxIsEmptyAndReady() async throws {
    let box = try pasteBox(answering: "bop/answers/saved/v1/bops/new-song.json")
    box.text = link
    await box.submit()
    box.leftBopPage()
    #expect(box.text == "")
    #expect(box.state == .ready)
}

// MARK: Arriving from outside the box, as Open in boppin's address

/// Holds a paste's answer until released, so a test can act while it is in flight.
private actor Held {
    private var held: CheckedContinuation<Void, Never>?
    private var waiting: CheckedContinuation<Void, Never>?

    func hold() async {
        await withCheckedContinuation { continuation in
            held = continuation
            waiting?.resume()
            waiting = nil
        }
    }

    func holding() async {
        guard held == nil else { return }
        await withCheckedContinuation { waiting = $0 }
    }

    func release() {
        held?.resume()
        held = nil
    }
}

@MainActor @Test func anArrivedLinkBopsAtOnceAndTheMakerLandsOnItsBopPage() async throws {
    let pasted = Pasted()
    let box = try pasteBox(answering: "bop/answers/saved/v1/bops/new-song.json", pasted: pasted)
    await box.arrived(link)
    let made = try await Answers.bop("bop/answers/saved/v1/bops/new-song.json")
    #expect(box.state == .made(made, looking: true))
    #expect(box.text == link)
    #expect(await pasted.texts == [link])
}

@MainActor @Test func anArrivedTextWithALinkInItBopsWhole() async throws {
    let pasted = Pasted()
    let box = try pasteBox(answering: "bop/answers/saved/v1/bops/new-song.json", pasted: pasted)
    let text = "Listen to this: \(link) 🎶"
    await box.arrived(text)
    #expect(box.state.made != nil)
    #expect(await pasted.texts == [text])
}

@MainActor @Test func anArrivedShortLinkIsAPasteThatLandsOnTheMakersBopPage() async throws {
    let pasted = Pasted()
    let box = try pasteBox(answering: "bop/answers/saved/v1/bops/known-song.json", pasted: pasted)
    await box.arrived("https://boppin.de/s/Ab3dE9xZ")
    let made = try await Answers.bop("bop/answers/saved/v1/bops/known-song.json")
    #expect(box.state.made == made)
    #expect(await pasted.texts == ["https://boppin.de/s/Ab3dE9xZ"])
}

@MainActor @Test func anArrivedLinkThatIsNoSongLinkGetsThePasteBoxsRefusal() async throws {
    let box = try pasteBox(answering: "paste/answers/saved/v1/bops/not-a-song-link.json")
    await box.arrived("https://example.com/about")
    let refused = try await Answers.refusal("paste/answers/saved/v1/bops/not-a-song-link.json")
    #expect(box.state == .refused(refused))
}

@MainActor @Test func arrivedWordsFrom3LettersGetSuggestionsAtOnceAndFewerGetNone() async throws {
    let pasted = Pasted()
    let api = try Answers.api(answering: "paste/answers/saved/v1/suggestions/words.json")
    let box = PasteBox(
        makeBop: { text in
            await pasted.add(text)
            return .refused(.noConnection)
        },
        suggest: { words in await api.suggestions(for: words) },
        pause: .seconds(60)
    )
    await box.arrived("blinding lights")
    guard case .songs(let songs) = box.panel else { Issue.record("no Suggestions: \(box.panel)"); return }
    #expect(songs.count == 5)
    #expect(box.text == "blinding lights")
    #expect(box.state == .ready)

    await box.arrived("ab")
    #expect(box.panel == .none)
    #expect(box.text == "ab")
    #expect(await pasted.texts.isEmpty)
}

@MainActor @Test func theBoxsOwnChangeAfterAnArrivalAsksForNothingMore() async throws {
    let pasted = Pasted()
    let box = try pasteBox(answering: "bop/answers/saved/v1/bops/new-song.json", pasted: pasted)
    await box.arrived(link)
    // The text field hears the box's text change and passes it on.
    await box.changed(from: "", to: link)
    #expect(await pasted.texts == [link])
    #expect(box.state.made != nil)
}

@MainActor @Test func anArrivalWhileBoppingReplacesThePasteAndTheEarlierAnswerNeverShows() async throws {
    let held = Held()
    let earlierAnswer = try Answers.api(answering: "paste/answers/saved/v1/bops/not-a-song.json")
    let laterAnswer = try Answers.api(answering: "bop/answers/saved/v1/bops/new-song.json")
    let box = PasteBox(
        makeBop: { text in
            guard text == link else { return await laterAnswer.makeBop(from: text) }
            await held.hold()
            return await earlierAnswer.makeBop(from: text)
        },
        pause: .zero
    )
    box.text = link
    let earlier = Task { await box.changed(from: "", to: link) }
    await held.holding()
    #expect(box.state == .bopping)

    let later = "https://www.deezer.com/track/908604612"
    await box.arrived(later)
    let made = try await Answers.bop("bop/answers/saved/v1/bops/new-song.json")
    #expect(box.state == .made(made, looking: true))

    await held.release()
    await earlier.value
    #expect(box.state == .made(made, looking: true))
    #expect(box.text == later)
}

@MainActor @Test func anArrivalWhileBoppingWordsDropsTheEarlierAnswerToo() async throws {
    let held = Held()
    let earlierAnswer = try Answers.api(answering: "bop/answers/saved/v1/bops/new-song.json")
    let box = PasteBox(
        makeBop: { text in
            await held.hold()
            return await earlierAnswer.makeBop(from: text)
        },
        pause: .zero
    )
    box.text = link
    let earlier = Task { await box.changed(from: "", to: link) }
    await held.holding()
    await box.arrived("ab")
    await held.release()
    await earlier.value
    #expect(box.state == .ready)
    #expect(box.text == "ab")
}

@MainActor @Test func anArrivalAfterARefusalClearsIt() async throws {
    let pasted = Pasted()
    let box = try pasteBox(answering: "paste/answers/saved/v1/bops/not-a-source-music-app.json", pasted: pasted)
    box.text = "https://tidal.com/track/1"
    await box.changed(from: "", to: box.text)
    #expect(box.state.refusal != nil)
    await box.arrived("ab")
    #expect(box.state == .ready)
    #expect(box.panel == .none)
    #expect(await pasted.texts == ["https://tidal.com/track/1"])
}

@MainActor @Test func leavingABopPageWhileAnArrivalBopsKeepsTheArrival() async throws {
    let held = Held()
    let answer = try Answers.api(answering: "bop/answers/saved/v1/bops/new-song.json")
    let box = PasteBox(
        makeBop: { text in
            await held.hold()
            return await answer.makeBop(from: text)
        },
        pause: .zero
    )
    let arrival = Task { await box.arrived(link) }
    await held.holding()
    box.leftBopPage()
    #expect(box.state == .bopping)
    #expect(box.text == link)
    await held.release()
    await arrival.value
    #expect(box.state.made != nil)
}

@MainActor @Test func eachArrivalIsCountedSoThePasteScreenStartsAfresh() async throws {
    let box = try pasteBox(answering: "bop/answers/saved/v1/bops/new-song.json")
    #expect(box.arrivals == 0)
    await box.arrived(link)
    await box.arrived(link)
    #expect(box.arrivals == 2)
}
