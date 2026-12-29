import BoppinKit
import Foundation
import Testing

private actor Calls {
    var texts: [String] = []
    func add(_ text: String) { texts.append(text) }
}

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

@MainActor @Test func aTypedLinkGetsTheBopThisLinkRowAndPickingItLandsOnTheBopPage() async throws {
    let link = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
    let (asked, pasted) = (Calls(), Calls())
    let box = try songSearch(suggesting: "words.json", asked: asked, pasted: pasted)
    await type(link, into: box)
    #expect(box.panel == .linkRow(link, isrc: false))
    #expect(box.state == .ready)
    // Until the box holds a link, its start is searched for as words.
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
    let asks = HeldCalls<SuggestionsOutcome>()
    let box = PasteBox(makeBop: { _ in .refused(.noConnection) }, suggest: asks.call, pause: .zero)
    box.text = "never gonna"
    let search = Task { await box.submit() }
    #expect(await eventually { asks.pending == 1 })
    box.text = "never gonna "
    let space = Task { await box.changed(from: "never gonna", to: "never gonna ") }
    try await settled()
    #expect(asks.texts == ["never gonna"])
    #expect(box.panel == .note(.finding))
    asks.answerAll(with: .songs([]))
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

private struct SuggestionsCase: Decodable {
    struct Step: Decodable {
        let comes: String
        let text: String?
        let to: Int?

        var says: String {
            "\(comes)\(text.map { " \"\($0)\"" } ?? "")\(to.map { " to search \($0)" } ?? "")"
        }
    }

    let then: [Step]
    let shows: String
    let note: String?
    let box: String
    let asked: [String]
    let bops: [String]

    var says: String {
        then.map(\.says).joined(separator: ", ")
    }
}

@MainActor private final class StepState {
    var started = false
    var done = false
}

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

private func searchAnswer(_ comes: String, finding song: Suggestion) -> SuggestionsOutcome? {
    switch comes {
    case "songs": .songs([song])
    case "no songs": .songs([])
    case "a link": .link
    case "an ISRC": .isrc
    case "the Visitor limit": .refused(Refusal(code: "songSearchLimit", canRetry: true))
    case "a Song search that is down": .refused(Refusal(code: "songSearchDown", canRetry: true))
    case "no answer": .refused(.noConnection)
    default: nil
    }
}

@MainActor @Test(.timeLimit(.minutes(1))) func theSuggestionsFollowTheirRuleCases() async throws {
    let cases: [SuggestionsCase] = try Answers.ruleCases("paste/cases/suggestions.json")
    #expect(cases.count > 50)
    let song = Suggestion(
        link: "https://www.deezer.com/track/908604612", title: "Never Gonna Give You Up", artist: "Rick Astley",
        album: nil, cover: nil)
    let pause = Duration.seconds(Look.Times.suggestionsPause)

    for rule in cases {
        let asks = HeldCalls<SuggestionsOutcome>()
        let bops = HeldCalls<PasteOutcome>()
        var refusals = 0
        let moments = Moments()
        var now = Duration.zero
        var pendingPauseTask: Task<Void, Never>?
        var activeAsk: (number: Int, words: String)?
        var searchTasks: [Int: [Task<Void, Never>]] = [:]
        var bopTasks: [Int: Task<Void, Never>] = [:]
        let box = PasteBox(
            makeBop: bops.call,
            suggest: asks.call,
            sleep: moments.sleep
        )
        defer {
            box.leftForMusicApps()
            asks.answerAll(with: .songs([]))
            bops.answerAll(with: .refused(.noConnection))
        }

        func run(_ label: String, joining text: String, _ action: @escaping @MainActor () async -> Void) async {
            let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
            let joiningActiveAsk = activeAsk?.words == trimmed && box.state != .bopping
            let prevSleeps = moments.sleepCount
            let prevAsks = asks.texts.count
            let prevBops = bops.texts.count
            let state = StepState()
            let task = Task {
                state.started = true
                await action()
                state.done = true
            }
            if joiningActiveAsk {
                #expect(await eventually { state.started }, "\(rule.says): \(label) didn't start")
                if !state.done, let active = activeAsk {
                    searchTasks[active.number, default: []].append(task)
                }
                return
            }
            #expect(
                await eventually {
                    state.done || (box.state == .bopping && bops.isPending(prevBops + 1))
                        || asks.isPending(prevAsks + 1)
                        || (box.state != .bopping && moments.sleepCount > prevSleeps)
                }, "\(rule.says): \(label) didn't settle")
            if !state.done, box.state == .bopping, bops.isPending(prevBops + 1) {
                bopTasks[prevBops + 1] = task
                pendingPauseTask = nil
                activeAsk = nil
            } else if !state.done, asks.isPending(prevAsks + 1) {
                searchTasks[prevAsks + 1, default: []].append(task)
                pendingPauseTask = nil
                if let words = asks.texts.last {
                    activeAsk = (prevAsks + 1, words)
                }
            } else if !state.done, moments.sleepCount > prevSleeps {
                pendingPauseTask = task
                activeAsk = nil
            } else if state.done, box.state != .bopping {
                pendingPauseTask = nil
                activeAsk = nil
            }
        }

        for step in rule.then {
            switch step.comes {
            case "typed", "pasted":
                let text = step.text ?? ""
                let old = step.comes == "typed" ? String(text.dropLast()) : box.text
                box.text = text
                await run(step.says, joining: text) { await box.changed(from: old, to: text) }
            case "the pause", "most of the pause":
                now += step.comes == "the pause" ? pause : pause * 2 / 3
                let prevAsks = asks.texts.count
                let woken = moments.pass(to: now)
                if woken > 0 {
                    #expect(
                        await eventually { asks.isPending(prevAsks + woken) },
                        "\(rule.says): pause started no search")
                    if let task = pendingPauseTask {
                        searchTasks[prevAsks + woken, default: []].append(task)
                        pendingPauseTask = nil
                    }
                    if let words = asks.texts.last {
                        activeAsk = (prevAsks + woken, words)
                    }
                }
            case "a pick":
                switch box.panel {
                case .songs(let songs):
                    await run("a pick", joining: "") { await box.pick(songs[0].link, cover: songs[0].cover) }
                case .linkRow(let link, _):
                    await run("a pick", joining: "") { await box.pick(link) }
                case .none, .note:
                    Issue.record("\(rule.says): nothing to pick")
                }
            case "a refusal":
                #expect(await eventually { box.state == .bopping }, "\(rule.says): nothing to refuse")
                refusals += 1
                bops.answer(refusals, with: .refused(Refusal(code: "notASong", canRetry: false)))
                if let task = bopTasks.removeValue(forKey: refusals) {
                    await task.value
                }
                #expect(box.state.refusal != nil, "\(rule.says): no refusal")
            case "Enter":
                await run("Enter", joining: box.text) { await box.submit() }
            case "the clear button":
                #expect(box.showsClearButton, "\(rule.says): no clear button")
                box.clear()
                pendingPauseTask = nil
                activeAsk = nil
            default:
                guard let answer = searchAnswer(step.comes, finding: song) else {
                    Issue.record("\(rule.says): no way to make \(step.comes) come in the iOS boppin app")
                    break
                }
                let number = step.to ?? asks.texts.count
                #expect(await eventually { asks.isPending(number) }, "\(rule.says): nothing asked to answer")
                asks.answer(number, with: answer)
                for task in searchTasks.removeValue(forKey: number) ?? [] {
                    await task.value
                }
                if activeAsk?.number == number {
                    activeAsk = nil
                }
            }
        }

        #expect(shown(box) == rule.shows, "\(rule.says)")
        #expect((box.state.refusal != nil ? "the reason" : nil) == rule.note, "\(rule.says)")
        #expect(box.text == rule.box, "\(rule.says)")
        #expect(asks.texts == rule.asked, "\(rule.says): asked \(asks.texts)")
        let bopped = bops.texts.map { $0 == song.link ? "the first song" : $0 }
        #expect(bopped == rule.bops, "\(rule.says): bopped \(bopped)")
    }
}
