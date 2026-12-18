import BoppinKit
import Foundation
import Synchronization
import Testing

private actor Calls {
    var texts: [String] = []
    func add(_ text: String) { texts.append(text) }
}

/// A Paste box with no pause before asking, whose Suggestions are the saved answer `suggestions/<file>` and whose
/// pastes all make the new song's bop, counting the words it asks for and the texts it pastes.
@MainActor private func songSearch(suggesting file: String, asked: Calls = Calls(), pasted: Calls = Calls()) throws
    -> PasteBox
{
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
    guard case .songs(let songs) = box.panel else {
        Issue.record("no Suggestions: \(box.panel)")
        return
    }
    #expect(songs.map(\.artist) == ["The Weeknd", "Emily Dawn", "Tebey", "Victoria Voss", "Loi"])
    #expect(box.state == .ready)
}

@MainActor @Test func pickingASuggestionPastesItsLinkAndLandsOnTheMakersBopPage() async throws {
    let pasted = Calls()
    let box = try songSearch(suggesting: "words.json", pasted: pasted)
    await type("blinding", into: box)
    guard case .songs(let songs) = box.panel else {
        Issue.record("no Suggestions: \(box.panel)")
        return
    }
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
    guard case .songs = box.panel else {
        Issue.record("no Suggestions: \(box.panel)")
        return
    }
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
    guard case .songs(let songs) = box.panel else {
        Issue.record("not the Suggestions for the box's words: \(box.panel)")
        return
    }
    #expect(songs.count == 5)
}

@MainActor @Test(.timeLimit(.minutes(1))) func whiteSpaceAddedToWordsStillAskedForAsksNothingAndKeepsTheirNote()
    async throws
{
    let asks = Asks()
    let box = PasteBox(makeBop: { _ in .refused(.noConnection) }, suggest: { await asks.suggest($0) }, pause: .zero)
    box.text = "never gonna"
    let search = Task { await box.submit() }
    #expect(await eventually { asks.pending == 1 })
    box.text = "never gonna "
    let space = Task { await box.changed(from: "never gonna", to: "never gonna ") }
    try await settled()
    #expect(asks.words == ["never gonna"])
    #expect(box.panel == .note(.finding))
    asks.answerAll()
    await space.value
    #expect(box.panel == .note(.noneFound))
    await search.value
}

@MainActor @Test func backFromTheBopPageNoSuggestionsShow() async throws {
    let box = try songSearch(suggesting: "words.json")
    await type("blinding", into: box)
    guard case .songs(let songs) = box.panel else {
        Issue.record("no Suggestions: \(box.panel)")
        return
    }
    await box.pick(songs[0].link)
    box.leftBopPage()
    #expect(box.panel == .none)
    #expect(box.text == "")
}

// MARK: The Suggestions' rule cases

private struct SuggestionsCase: Decodable {
    struct Step: Decodable {
        let comes: String
        let text: String?
    }

    let then: [Step]
    let shows: String
    let note: String?
    let box: String
    let asked: [String]

    var says: String {
        then.map { step in step.text.map { "\(step.comes) \"\($0)\"" } ?? step.comes }.joined(separator: ", ")
    }
}

/// How many texts the Paste box is still taking in, each on a task of its own.
@MainActor private final class Typing {
    var inFlight = 0
}

/// Each Song search, held until the test answers it.
private final class Asks: Sendable {
    private struct Held {
        var words: [String] = []
        var waiting: [CheckedContinuation<SuggestionsOutcome, Never>] = []
    }

    private let held = Mutex(Held())

    func suggest(_ words: String) async -> SuggestionsOutcome {
        await withCheckedContinuation { waiting in
            held.withLock { held in
                held.words.append(words)
                held.waiting.append(waiting)
            }
        }
    }

    func answerLatest(with outcome: SuggestionsOutcome) {
        held.withLock { $0.waiting.popLast() }?.resume(returning: outcome)
    }

    /// Answers every search still held, so none is left hanging when the test ends.
    func answerAll() {
        let waiting = held.withLock { held in
            defer { held.waiting = [] }
            return held.waiting
        }
        for one in waiting { one.resume(returning: .songs([])) }
    }

    var words: [String] {
        held.withLock { $0.words }
    }

    var pending: Int {
        held.withLock { $0.waiting.count }
    }
}

/// What the Suggestions show, in the rule cases' words: nothing while a refusal's note shows, as the first screen shows
/// that note in their place.
@MainActor private func shown(_ box: PasteBox) -> String {
    if box.state.refusal != nil { return "nothing" }
    switch box.panel {
    case .none: return "nothing"
    case .songs: return "songs"
    case .linkRow(_, let isrc): return isrc ? "isrc row" : "link row"
    case .note(.finding): return "songSearchFinding"
    case .note(.noneFound): return "songSearchNone"
    case .note(.keepTyping): return "songSearchShort"
    case .note(.emptyBox): return "songSearchEmpty"
    case .note(.refused(let refusal)): return refusal.code
    }
}

/// Given the time to show what a step does.
private func settled() async throws {
    try await Task.sleep(for: .milliseconds(20))
}

/// The rule cases boppin.de's Suggestions are tested against, step by step, through the Paste box on the test's clock:
/// typed text arrives as at its last keystroke, and the pause in typing is boppin.de's.
@MainActor @Test(.timeLimit(.minutes(1))) func theSuggestionsFollowTheirRuleCases() async throws {
    let cases: [SuggestionsCase] = try Answers.ruleCases("paste/cases/suggestions.json")
    #expect(cases.count > 15)
    let song = Suggestion(
        link: "https://www.deezer.com/track/908604612", title: "Never Gonna Give You Up", artist: "Rick Astley",
        album: nil, cover: nil)
    let pause = Duration.seconds(Look.Times.suggestionsPause)

    for rule in cases {
        let asks = Asks()
        let moments = Moments()
        var now = Duration.zero
        var typed: (words: String, at: Duration) = ("", .zero)
        let typing = Typing()
        let box = PasteBox(
            makeBop: { _ in .refused(Refusal(code: "notASong", canRetry: false)) },
            suggest: { await asks.suggest($0) },
            sleep: moments.sleep
        )
        defer { asks.answerAll() }

        for step in rule.then {
            switch step.comes {
            case "typed", "pasted":
                let text = step.text ?? ""
                let old = step.comes == "typed" ? String(text.dropLast()) : box.text
                box.text = text
                typed = (text.trimmingCharacters(in: .whitespaces), now)
                typing.inFlight += 1
                Task {
                    await box.changed(from: old, to: text)
                    typing.inFlight -= 1
                }
            case "the pause", "most of the pause":
                // The pause passes once the box has started it, or has taken the text in with none: passed before, it
                // started after on a busy runner and never ended (iOS Build runs 49708953976 and 49711898701). Text whose
                // search is out starts none, and is in flight until the answer.
                _ = await eventually {
                    typing.inFlight == 0 || moments.waiting.contains(typed.at + pause)
                        || (asks.pending > 0 && asks.words.last == typed.words)
                }
                now += step.comes == "the pause" ? pause : pause * 2 / 3
                moments.pass(to: now)
            case "songs", "no songs", "no answer":
                #expect(await eventually { asks.pending > 0 }, "\(rule.says): nothing asked to answer")
                asks.answerLatest(
                    with: step.comes == "songs"
                        ? .songs([song]) : step.comes == "no songs" ? .songs([]) : .refused(.noConnection))
            case "a pick":
                switch box.panel {
                case .songs(let songs): Task { await box.pick(songs[0].link, cover: songs[0].cover) }
                case .linkRow(let link, _): Task { await box.pick(link) }
                case .none, .note: Issue.record("\(rule.says): nothing to pick")
                }
            case "a refusal":
                // The Paste box's every wait here is refused at once.
                #expect(await eventually { box.state.refusal != nil }, "\(rule.says): no refusal")
            case "Enter":
                Task { await box.submit() }
            case "the clear button":
                #expect(box.showsClearButton, "\(rule.says): no clear button")
                box.clear()
            default:
                Issue.record("\(rule.says): no way to make \(step.comes) come in the iOS boppin app")
            }
            try await settled()
        }

        // The box's tasks run beside the test, so their last effects are waited for: slept for, an ask came after the
        // check on a busy runner (iOS Build run 49708953976).
        #expect(await eventually { shown(box) == rule.shows }, "\(rule.says)")
        #expect(await eventually { (box.state.refusal != nil ? "the reason" : nil) == rule.note }, "\(rule.says)")
        #expect(await eventually { box.text == rule.box }, "\(rule.says)")
        #expect(await eventually { asks.words == rule.asked }, "\(rule.says): asked \(asks.words)")
    }
}
