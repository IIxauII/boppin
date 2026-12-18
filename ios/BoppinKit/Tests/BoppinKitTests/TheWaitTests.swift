import BoppinKit
import Foundation
import Synchronization
import Testing

// A paste's and a Claimed link's wait on the first screen, and a share's on the Share card, by the test's own clock
// (`Moments`), against the saved answers.

private let english = Locale(identifier: "en_US")
private let german = Locale(identifier: "de_DE")

/// Each request a wait sends, held until the test answers it, whether or not anyone still waits for it.
private final class Requests: Sendable {
    private struct Held {
        var texts: [String] = []
        var waiting: [Int: CheckedContinuation<PasteOutcome, Never>] = [:]
        var answers: [Int: PasteOutcome] = [:]
    }

    private let held = Mutex(Held())

    func makeBop(_ text: String) async -> PasteOutcome {
        let number = held.withLock { held in
            held.texts.append(text)
            return held.texts.count
        }
        return await withCheckedContinuation { waiting in
            let answer = held.withLock { held -> PasteOutcome? in
                if let answer = held.answers.removeValue(forKey: number) { return answer }
                held.waiting[number] = waiting
                return nil
            }
            if let answer { waiting.resume(returning: answer) }
        }
    }

    /// Answers request `number`, counted from 1.
    func answer(_ number: Int, with outcome: PasteOutcome) {
        let waiting = held.withLock { held -> CheckedContinuation<PasteOutcome, Never>? in
            if let waiting = held.waiting.removeValue(forKey: number) { return waiting }
            held.answers[number] = outcome
            return nil
        }
        waiting?.resume(returning: outcome)
    }

    /// Answers every request still held, so none is left hanging when the test ends.
    func answerAll(with outcome: PasteOutcome) {
        let waiting = held.withLock { held in
            defer { held.waiting = [:] }
            return Array(held.waiting.values)
        }
        for one in waiting { one.resume(returning: outcome) }
    }

    var texts: [String] {
        held.withLock { $0.texts }
    }
}

/// Each read of a Claimed link's bop, or each request of a share, held at the transport until the test answers it.
private final class Reads: Sendable {
    typealias Answer = Result<(Data, URLResponse), any Error>

    private struct Held {
        var count = 0
        var waiting: [Int: CheckedContinuation<(Data, URLResponse), any Error>] = [:]
        var answers: [Int: Answer] = [:]
    }

    private let held = Mutex(Held())

    func transport(_ request: URLRequest) async throws -> (Data, URLResponse) {
        let number = held.withLock { held in
            held.count += 1
            return held.count
        }
        return try await withCheckedThrowingContinuation { waiting in
            let answer = held.withLock { held -> Answer? in
                if let answer = held.answers.removeValue(forKey: number) { return answer }
                held.waiting[number] = waiting
                return nil
            }
            if let answer { waiting.resume(with: answer) }
        }
    }

    /// Answers read `number`, counted from 1.
    func answer(_ number: Int, with answer: Answer) {
        let waiting = held.withLock { held -> CheckedContinuation<(Data, URLResponse), any Error>? in
            if let waiting = held.waiting.removeValue(forKey: number) { return waiting }
            held.answers[number] = answer
            return nil
        }
        waiting?.resume(with: answer)
    }

    /// Answers every read still held, so none is left hanging when the test ends.
    func answerAll() {
        let waiting = held.withLock { held in
            defer { held.waiting = [:] }
            return Array(held.waiting.values)
        }
        for one in waiting { one.resume(throwing: URLError(.cancelled)) }
    }

    var count: Int {
        held.withLock { $0.count }
    }

    /// The saved answer at `path`, as the Worker sent it.
    static func saved(_ path: String) throws -> Answer {
        let (status, body) = try Answers.answer(path)
        return .success(
            (
                body,
                HTTPURLResponse(url: BuildSettings.boppinDe, statusCode: status, httpVersion: nil, headerFields: nil)!
            ))
    }

    /// No connection, which can be tried again.
    static var offline: Answer {
        .failure(URLError(.notConnectedToInternet))
    }
}

/// A Claimed link to the saved known bop, read through `reads`, with Deezer as the Saved music app or none.
@MainActor private func claimedLink(_ reads: Reads, saved: Bool) -> ClaimedLinkOpening {
    ClaimedLinkOpening(
        ClaimedLink(URL(string: "https://boppin.de/s/Ab3dE9xZ")!)!,
        savedMusicApp: saved ? MusicApp(id: "deezer", name: "Deezer") : nil,
        api: BoppinAPI(base: BuildSettings.boppinDe) { try await reads.transport($0) },
        socket: { _ in LiveBop.Connection(messages: AsyncThrowingStream { $0.finish() }, close: {}) },
        clock: { LiveBop.Clock(elapsed: { 1 }, wait: { _ in try? await Task.sleep(for: .seconds(3600)) }) },
        openMusicApp: { _ in }
    )
}

private let read = "bop/answers/saved/v1/bops/read"

private func outcome(_ path: String) async throws -> PasteOutcome {
    try await Answers.api(answering: path).makeBop(from: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")
}

private func at(_ seconds: Double) -> Duration {
    .milliseconds(Int((seconds * 1000).rounded()))
}

/// A Paste box on the test's clock, each request held by `requests`.
@MainActor private func pasteBox(_ requests: Requests, _ moments: Moments) -> PasteBox {
    PasteBox(makeBop: requests.makeBop, pause: .zero, sleep: moments.sleep)
}

/// Waits for wait number `number` to have sent its request and set its clock at `start`.
@MainActor private func started(_ number: Int, at start: Duration, _ requests: Requests, _ moments: Moments) async
    -> Bool
{
    await started(number, at: start, sent: { requests.texts.count }, moments)
}

@MainActor private func started(_ number: Int, at start: Duration, sent: () -> Int, _ moments: Moments) async -> Bool {
    await eventually {
        sent() == number && moments.waiting.contains(start + IntoTheWait.takingAWhile)
            && moments.waiting.contains(start + IntoTheWait.givesUp)
    }
}

/// Lets time pass to `time` one clock at a time, each telling the screen reader one thing (that it takes a while,
/// or the give-up), so two that fall due together come in their order.
@MainActor private func pass(to time: Duration, _ box: PasteBox, _ moments: Moments) async {
    await pass(to: time, told: { box.told.count }, moments)
}

@MainActor private func pass(to time: Duration, told: () -> Int, _ moments: Moments) async {
    while let next = moments.waiting.first, next <= time {
        let before = told()
        let due = moments.waiting.filter { $0 == next }.count
        moments.pass(to: next)
        #expect(await eventually { told() == before + due }, "nothing told at \(next)")
    }
    moments.pass(to: time)
}

private struct WaitCase: Decodable {
    struct Then: Decodable {
        let atS: Double
        let comes: String
        let to: Int?
    }

    let starts: String?
    let then: [Then]
    let atS: Double
    let `is`: String
    let box: String?
    let ink: String?
    let clearButton: Bool?
    let pickedLabel: Bool?
    let asksFor: String?
    let note: String?
    let tryAgain: Bool
    let told: [String]
    let turnsPerMinute: Double?

    var holds: Holds {
        Holds(
            is: `is`, box: box, ink: ink, clearButton: clearButton, pickedLabel: pickedLabel, asksFor: asksFor,
            note: note,
            tryAgain: tryAgain, told: told, turnsPerMinute: turnsPerMinute
        )
    }

    var says: String {
        let events = then.map { event in
            ", \(event.comes)\(event.to.map { wait in " to wait \(wait)" } ?? "") at \(event.atS) s"
        }
        return "\(starts ?? "no wait")\(events.joined()), at \(atS) s"
    }
}

/// What holds at a moment, in the rule cases' words.
private struct Holds: Equatable, CustomStringConvertible {
    let `is`: String
    let box: String?
    let ink: String?
    let clearButton: Bool?
    let pickedLabel: Bool?
    let asksFor: String?
    let note: String?
    let tryAgain: Bool
    let told: [String]
    let turnsPerMinute: Double?

    var description: String {
        let clear = clearButton.map { $0 ? "with" : "without" } ?? "-"
        let label = pickedLabel.map { $0 ? "the pick's" : "not the pick's" } ?? "-"
        let turns = turnsPerMinute.map { "\($0) turns a minute" } ?? "no record"
        return
            "\(`is`), box \(box ?? "-") in \(ink ?? "-") ink \(clear) the clear button, label \(label), asks for \(asksFor ?? "-"), note \(note ?? "-"), Try again \(tryAgain), told \(told), \(turns)"
    }
}

/// The texts a case's words stand for.
private enum Words {
    static let paste = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
    static let newerPaste = "https://www.deezer.com/track/908604612"
    static let typedWords = "never gonna"
    static let pick = "https://music.apple.com/de/album/x/1559885420?i=1559885421"
    static let pickCover = URL(string: "https://cdn-images.dzcdn.net/images/cover/pick/250x250.jpg")!
    /// The paste with its last letter taken away, as a person types.
    static let changedText = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQ"

    static func named(_ text: String) -> String {
        [
            paste: "the paste", newerPaste: "the newer paste", typedWords: "the typed words", pick: "the pick",
            changedText: "the changed text",
        ][text] ?? text
    }
}

/// A refusal in the rule cases' words: the give-up's, or any other's own reason. No answer has no sentence.
private func noted(_ refusal: Refusal) -> String? {
    refusal.isNoAnswer ? nil : refusal == .notBoppinsAnswer ? "musicAppNotAnswering" : "the reason"
}

/// What a screen reader was told, in the rule cases' words.
private func named(_ told: PasteBox.Told) -> String {
    switch told {
    case .bopping: "pasteBoxBopping"
    case .openingIn: "openingIn"
    case .takingAWhile: "takingAWhile"
    case .boppinTakingAWhile: "boppinTakingAWhile"
    case .refused(let refusal): noted(refusal) ?? "the reason"
    case .tryAgain: "tryAgain"
    }
}

/// The cases the iOS boppin app follows: a paste's or a pick's Back during its wait is boppin.de's and Android's
/// alone, since only a Claimed link's wait has a Back here.
private func waitCases() throws -> [WaitCase] {
    try Answers.ruleCases("paste/cases/the-wait.json")
}

/// The rule cases boppin.de's wait is tested against, run through the Paste box with its requests answered by the
/// saved answers at the cases' moments: a paste's and a pick's, and a Claimed link's, which the Paste box runs under
/// the link's screen.
@MainActor @Test(.timeLimit(.minutes(2))) func theFirstScreensWaitsFollowTheWaitsRuleCases() async throws {
    let cases = try waitCases().filter { $0.starts != "share" }
    #expect(cases.count > 40)
    #expect(cases.filter { $0.starts?.hasPrefix("Claimed link") ?? false }.count >= 9)
    let bop = try await outcome("bop/answers/saved/v1/bops/new-song.json")
    let refusal = try await outcome("paste/answers/saved/v1/bops/not-a-song.json")
    let retryable = try await outcome("paste/answers/saved/v1/bops/look-failed.json")
    guard case .refused(let notASong) = refusal, !notASong.canRetry, case .refused(let lookFailed) = retryable,
        lookFailed.canRetry
    else {
        Issue.record("the saved refusals aren't one that can't be tried again and one that can")
        return
    }

    for rule in cases {
        let requests = Requests()
        let reads = Reads()
        let moments = Moments()
        let box = pasteBox(requests, moments)
        let claimed = rule.starts?.hasPrefix("Claimed link") ?? false
        var opened: ClaimedLinkOpening?
        let sent = { claimed ? reads.count : requests.texts.count }
        var tapped = false
        defer {
            requests.answerAll(with: refusal)
            reads.answerAll()
        }

        switch rule.starts {
        case "paste":
            box.text = Words.paste
            Task { await box.changed(from: "", to: Words.paste) }
            #expect(await started(1, at: .zero, requests, moments), "\(rule.says): the paste started no wait")
        case "pick":
            box.text = Words.typedWords
            Task { await box.pick(Words.pick, cover: Words.pickCover) }
            #expect(await started(1, at: .zero, requests, moments), "\(rule.says): the pick started no wait")
        case "Claimed link", "Claimed link, Saved music app":
            let opening = claimedLink(reads, saved: rule.starts == "Claimed link, Saved music app")
            opened = opening
            Task { await box.open(opening) }
            #expect(await started(1, at: .zero, sent: sent, moments), "\(rule.says): the Claimed link started no wait")
        case nil:
            break
        case let starts?:
            Issue.record("\(rule.says): no way to start a wait with \(starts)")
        }

        for event in rule.then {
            let now = at(event.atS)
            await pass(to: now, box, moments)
            switch event.comes {
            case "the bop", "a refusal", "a refusal that can be tried again", "no answer":
                let number = event.to ?? sent()
                let live = number == sent() && box.state == .bopping
                if claimed {
                    let answer: Reads.Answer =
                        switch event.comes {
                        case "the bop": try Reads.saved("\(read)/known-bop.json")
                        case "a refusal": try Reads.saved("\(read)/no-such-bop.json")
                        case "a refusal that can be tried again": try Reads.saved(lookFailedAnswer)
                        default: Reads.offline
                        }
                    reads.answer(number, with: answer)
                } else {
                    let answer =
                        switch event.comes {
                        case "the bop": bop
                        case "a refusal": refusal
                        case "a refusal that can be tried again": retryable
                        default: PasteOutcome.refused(.noConnection)
                        }
                    requests.answer(number, with: answer)
                }
                if live {
                    #expect(await eventually { box.state != .bopping }, "\(rule.says): the answer didn't end the wait")
                } else {
                    // Given the time to show, were it taken.
                    try await Task.sleep(for: .milliseconds(20))
                }
            case "Try again":
                let again = box.canTryAgain
                Task { await box.tryAgain() }
                if again {
                    #expect(
                        await started(sent() + 1, at: now, sent: sent, moments),
                        "\(rule.says): Try again started no wait")
                }
            case "a change to the box":
                let old = box.text
                box.text = Words.changedText
                await box.changed(from: old, to: Words.changedText)
            case "a newer paste":
                let old = box.text
                box.text = Words.newerPaste
                Task { await box.changed(from: old, to: Words.newerPaste) }
                #expect(
                    await started(requests.texts.count + 1, at: now, requests, moments),
                    "\(rule.says): the newer paste started no wait")
            case "Back":
                if let opened {
                    box.closedClaimedLink(opened)
                } else {
                    box.leftBopPage()
                }
            case "a tap on the record":
                tapped.toggle()
            default:
                Issue.record("\(rule.says): no way to make \(event.comes) come")
            }
        }
        await pass(to: at(rule.atS), box, moments)

        let waiting = box.state == .bopping
        let state =
            switch box.state {
            case .ready: "at rest"
            case .bopping: "waiting"
            case .refused: "refused"
            case .made, .received: "landed"
            }
        let shown: String? = box.state == .received ? nil : box.text.isEmpty ? "nothing" : Words.named(box.text)
        let holds = Holds(
            is: state,
            box: shown,
            ink: shown == nil || shown == "nothing" ? nil : box.waitingInSight ? "grey" : "full",
            clearButton: shown == nil ? nil : box.showsClearButton,
            pickedLabel: shown == nil ? nil : box.label == Words.pickCover,
            asksFor: !waiting ? nil : claimed ? "the Claimed link" : requests.texts.last.map(Words.named),
            note: box.state.refusal.flatMap(noted),
            tryAgain: box.canTryAgain,
            told: box.told.map(named),
            turnsPerMinute: Turntable.turnsPerMinute(waiting: waiting, tapped: tapped)
        )
        #expect(holds == rule.holds, "\(rule.says)")
    }
}

/// A refusal that trying again can help, as the Worker gives it to any request.
private let lookFailedAnswer = "paste/answers/saved/v1/bops/look-failed.json"

/// The rule cases' share: the Share card's wait, which has no box and shows no record once it has ended, its requests
/// answered by the saved answers at the cases' moments.
@MainActor @Test(.timeLimit(.minutes(2))) func theShareCardsWaitFollowsTheWaitsRuleCases() async throws {
    let cases = try waitCases().filter { $0.starts == "share" }
    #expect(cases.count >= 10)

    for rule in cases {
        let requests = Reads()
        let moments = Moments()
        let card = ShareCard(
            api: BoppinAPI(base: BuildSettings.boppinDe) { try await requests.transport($0) }, sleep: moments.sleep)
        defer { requests.answerAll() }
        Task { await card.bop(Words.paste) }
        #expect(
            await started(1, at: .zero, sent: { requests.count }, moments), "\(rule.says): the share started no wait")

        for event in rule.then {
            let now = at(event.atS)
            await pass(to: now, told: { card.told.count }, moments)
            switch event.comes {
            case "the bop", "a refusal", "a refusal that can be tried again", "no answer":
                let number = event.to ?? requests.count
                let live = number == requests.count && card.state == .bopping
                let answer: Reads.Answer =
                    switch event.comes {
                    case "the bop": try Reads.saved("bop/answers/saved/v1/bops/new-song.json")
                    case "a refusal": try Reads.saved("paste/answers/saved/v1/bops/not-a-song.json")
                    case "a refusal that can be tried again": try Reads.saved(lookFailedAnswer)
                    default: Reads.offline
                    }
                requests.answer(number, with: answer)
                if live {
                    #expect(await eventually { card.state != .bopping }, "\(rule.says): the answer didn't end the wait")
                } else {
                    try await Task.sleep(for: .milliseconds(20))
                }
            case "Try again":
                let again = card.canTryAgain
                Task { await card.tryAgain() }
                if again {
                    #expect(
                        await started(requests.count + 1, at: now, sent: { requests.count }, moments),
                        "\(rule.says): Try again started no wait")
                }
            default:
                Issue.record("\(rule.says): no way to make \(event.comes) come on the Share card")
            }
        }
        await pass(to: at(rule.atS), told: { card.told.count }, moments)

        let waiting = card.state == .bopping
        let state =
            switch card.state {
            case .bopping: "waiting"
            case .refused: "refused"
            case .handingOver: "landed"
            }
        let holds = Holds(
            is: state,
            box: nil,
            ink: nil,
            clearButton: nil,
            pickedLabel: nil,
            asksFor: waiting ? "the share" : nil,
            note: card.state.refusal.flatMap(noted),
            tryAgain: card.canTryAgain,
            told: card.told.map(named),
            turnsPerMinute: waiting ? Turntable.turnsPerMinute(waiting: true, tapped: false) : nil
        )
        #expect(holds == rule.holds, "\(rule.says)")
    }
}

/// Answers each request with the saved answer at `path`, `after` that long on `moments`.
private func api(answering path: String, after delay: Duration, on moments: Moments) throws -> BoppinAPI {
    let (status, body) = try Answers.answer(path)
    return BoppinAPI(base: BuildSettings.boppinDe) { request in
        try await moments.sleep(delay)
        return (body, HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!)
    }
}

@MainActor @Test func aSlowMusicAppIsToldAt2sAndGivenUpOnAt10sWithTryAgainAndItsLateBopIsDropped() async throws {
    let moments = Moments()
    let box = PasteBox(
        api: try api(
            answering: "bop/answers/by-hand/v1/bops/answers-after-20-s.json", after: .seconds(20), on: moments),
        sleep: moments.sleep)
    box.text = Words.paste
    let wait = Task { await box.changed(from: "", to: Words.paste) }
    #expect(await eventually { moments.waiting == [IntoTheWait.takingAWhile, IntoTheWait.givesUp, .seconds(20)] })
    #expect(box.state == .bopping)
    #expect(box.told == [.bopping])

    moments.pass(to: IntoTheWait.takingAWhile - .milliseconds(1))
    #expect(box.told == [.bopping])
    moments.pass(to: IntoTheWait.takingAWhile)
    #expect(await eventually { box.told == [.bopping, .takingAWhile] })
    moments.pass(to: IntoTheWait.givesUp - .milliseconds(1))
    #expect(box.state == .bopping)
    moments.pass(to: IntoTheWait.givesUp)
    await wait.value
    #expect(box.state == .refused(.notBoppinsAnswer))
    #expect(box.canTryAgain)
    #expect(box.text == Words.paste)
    #expect(box.told == [.bopping, .takingAWhile, .refused(.notBoppinsAnswer)])
    #expect(
        Texts.says(.notBoppinsAnswer, locale: english)
            == "A music service isn't answering right now. Try again in a minute.")

    // The request's own limit is longer: its bop at 20 s is dropped.
    moments.pass(to: .seconds(20))
    try await Task.sleep(for: .milliseconds(20))
    #expect(box.state == .refused(.notBoppinsAnswer))
}

@MainActor @Test func aRefusedPickKeepsTheTypedWordsAndTryAgainPicksItAgain() async throws {
    let requests = Requests()
    let moments = Moments()
    let box = pasteBox(requests, moments)
    defer { requests.answerAll(with: .refused(.noConnection)) }
    box.text = Words.typedWords
    let pick = Task { await box.pick(Words.pick) }
    #expect(await started(1, at: .zero, requests, moments))
    #expect(box.panel == .none)
    #expect(box.text == Words.typedWords)

    requests.answer(1, with: try await outcome("paste/answers/saved/v1/bops/look-failed.json"))
    await pick.value
    #expect(box.state.refusal?.code == "lookFailed")
    #expect(box.text == Words.typedWords)

    let again = Task { await box.tryAgain() }
    #expect(await started(2, at: .zero, requests, moments))
    #expect(box.state == .bopping)
    #expect(requests.texts == [Words.pick, Words.pick])
    #expect(box.text == Words.typedWords)
    requests.answer(2, with: try await outcome("bop/answers/saved/v1/bops/new-song.json"))
    await again.value
    #expect(box.state.made != nil)
}

@MainActor @Test func aPasteByAddressStartsTheSameWaitFromRest() async throws {
    let requests = Requests()
    let moments = Moments()
    let box = pasteBox(requests, moments)
    defer { requests.answerAll(with: .refused(.noConnection)) }
    box.text = "never"
    let arrival = Task { await box.arrived(Words.paste) }
    #expect(await started(1, at: .zero, requests, moments))
    #expect(box.state == .bopping)
    #expect(box.text == Words.paste)
    #expect(box.panel == .none)
    #expect(box.told == [.bopping])

    moments.pass(to: IntoTheWait.takingAWhile)
    #expect(await eventually { box.told == [.bopping, .takingAWhile] })
    requests.answer(1, with: try await outcome("bop/answers/saved/v1/bops/new-song.json"))
    await arrival.value
    #expect(box.state.made != nil)
    #expect(box.told == [.bopping, .takingAWhile])
}

@MainActor @Test func anArrivalInPlaceOfAWaitStopsItsClock() async throws {
    let requests = Requests()
    let moments = Moments()
    let box = pasteBox(requests, moments)
    defer { requests.answerAll(with: .refused(.noConnection)) }
    box.text = Words.paste
    let first = Task { await box.changed(from: "", to: Words.paste) }
    #expect(await started(1, at: .zero, requests, moments))
    moments.pass(to: .seconds(1))

    let arrival = Task { await box.arrived(Words.newerPaste) }
    #expect(await started(2, at: .seconds(1), requests, moments))
    await first.value
    #expect(moments.waiting == [IntoTheWait.takingAWhile + .seconds(1), IntoTheWait.givesUp + .seconds(1)])
    moments.pass(to: IntoTheWait.takingAWhile)
    #expect(box.told == [.bopping, .bopping])

    requests.answer(2, with: try await outcome("bop/answers/saved/v1/bops/new-song.json"))
    await arrival.value
    #expect(box.state.made != nil)
    #expect(box.told == [.bopping, .bopping])
}

@Test(arguments: [
    (
        english, "bopping", "A music app is taking a while.",
        "A music service isn't answering right now. Try again in a minute."
    ),
    (
        german, "bopping", "Eine Musik-App braucht gerade etwas länger.",
        "Ein Musikdienst antwortet gerade nicht. Versuch es in einer Minute noch mal."
    ),
])
func aScreenReaderIsToldTheWaitInTheDevicesLanguage(
    locale: Locale, bopping: String, takingAWhile: String, gaveUp: String
) {
    #expect(Texts.spoken(.bopping, locale: locale) == bopping)
    #expect(Texts.spoken(.takingAWhile, locale: locale) == takingAWhile)
    #expect(Texts.spoken(.refused(.notBoppinsAnswer), locale: locale) == gaveUp)
}

@Test(arguments: [
    (english, "Opening in Deezer", "boppin is taking a while."),
    (german, "Wird in Deezer geöffnet", "boppin braucht gerade etwas länger."),
])
func aScreenReaderIsToldAClaimedLinksWaitInTheDevicesLanguage(locale: Locale, openingIn: String, takingAWhile: String) {
    #expect(Texts.spoken(.openingIn("Deezer"), locale: locale) == openingIn)
    #expect(Texts.spoken(.boppinTakingAWhile, locale: locale) == takingAWhile)
}

@MainActor @Test func aClaimedLinkThatTakes20sIsGivenUpOnAt10sWithThePastesWordsAndItsLateBopIsDropped() async throws {
    let moments = Moments()
    let box = PasteBox(makeBop: { _ in .refused(.noConnection) }, sleep: moments.sleep)
    let opening = ClaimedLinkOpening(
        ClaimedLink(URL(string: "https://boppin.de/s/Ab3dE9xZ")!)!,
        savedMusicApp: MusicApp(id: "deezer", name: "Deezer"),
        api: try api(answering: "\(read)/known-bop.json", after: .seconds(20), on: moments),
        openMusicApp: { _ in }
    )
    let wait = Task { await box.open(opening) }
    #expect(await eventually { moments.waiting == [IntoTheWait.takingAWhile, IntoTheWait.givesUp, .seconds(20)] })
    #expect(box.state == .bopping)
    #expect(box.claimed === opening)
    #expect(box.told == [.openingIn("Deezer")])

    moments.pass(to: IntoTheWait.takingAWhile - .milliseconds(1))
    #expect(box.told == [.openingIn("Deezer")])
    moments.pass(to: IntoTheWait.takingAWhile)
    #expect(await eventually { box.told == [.openingIn("Deezer"), .boppinTakingAWhile] })
    moments.pass(to: IntoTheWait.givesUp - .milliseconds(1))
    #expect(box.state == .bopping)
    moments.pass(to: IntoTheWait.givesUp)
    await wait.value
    #expect(box.state == .refused(.notBoppinsAnswer))
    #expect(box.claimed == nil)
    #expect(box.refusedClaimedLink)
    #expect(box.canTryAgain)
    #expect(box.text.isEmpty)
    #expect(box.told == [.openingIn("Deezer"), .boppinTakingAWhile, .refused(.notBoppinsAnswer)])
    #expect(
        Texts.says(.notBoppinsAnswer, locale: english)
            == "A music service isn't answering right now. Try again in a minute.")

    // The read's own limit is longer: its bop at 20 s is dropped.
    moments.pass(to: .seconds(20))
    try await Task.sleep(for: .milliseconds(20))
    #expect(box.state == .refused(.notBoppinsAnswer))
    #expect(opening.state.bopPage == nil)
}

@MainActor @Test func backDuringAClaimedLinksWaitEndsItWithNoNoteAndDropsItsBop() async throws {
    let reads = Reads()
    let moments = Moments()
    let box = PasteBox(makeBop: { _ in .refused(.noConnection) }, sleep: moments.sleep)
    defer { reads.answerAll() }
    let opening = claimedLink(reads, saved: false)
    let wait = Task { await box.open(opening) }
    #expect(await started(1, at: .zero, sent: { reads.count }, moments))
    moments.pass(to: .seconds(3))
    #expect(await eventually { box.told == [.bopping, .boppinTakingAWhile] })

    box.closedClaimedLink(opening)
    #expect(box.state == .ready)
    #expect(box.claimed == nil)
    #expect(box.state.refusal == nil)
    #expect(!box.canTryAgain)
    #expect(box.text.isEmpty)
    #expect(box.told == [.bopping, .boppinTakingAWhile])
    #expect(await eventually { moments.waiting.isEmpty }, "the wait's clock still runs")

    reads.answer(1, with: try Reads.saved("\(read)/known-bop.json"))
    await wait.value
    try await Task.sleep(for: .milliseconds(20))
    #expect(box.state == .ready)
    #expect(opening.state.bopPage == nil)
}

@MainActor @Test func aClaimedLinkTakesThePlaceOfAPasteInFlightAndEmptiesTheBox() async throws {
    let requests = Requests()
    let reads = Reads()
    let moments = Moments()
    let box = pasteBox(requests, moments)
    defer {
        requests.answerAll(with: .refused(.noConnection))
        reads.answerAll()
    }
    box.text = Words.paste
    let paste = Task { await box.changed(from: "", to: Words.paste) }
    #expect(await started(1, at: .zero, requests, moments))
    moments.pass(to: .seconds(1))

    let opening = claimedLink(reads, saved: true)
    let claim = Task { await box.open(opening) }
    #expect(await started(1, at: .seconds(1), sent: { reads.count }, moments))
    await paste.value
    #expect(box.text.isEmpty)
    #expect(box.claimed === opening)
    #expect(moments.waiting == [IntoTheWait.takingAWhile + .seconds(1), IntoTheWait.givesUp + .seconds(1)])

    requests.answer(1, with: try await outcome("bop/answers/saved/v1/bops/new-song.json"))
    try await Task.sleep(for: .milliseconds(20))
    #expect(box.state == .bopping)
    reads.answer(1, with: try Reads.saved("\(read)/known-bop.json"))
    await claim.value
    #expect(box.state == .received)
    #expect(box.state.made == nil)
    #expect(box.label == URL(string: "https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673"))
    #expect(opening.state.bopPage?.bop.title == "Never Gonna Give You Up")
    #expect(box.told == [.bopping, .openingIn("Deezer")])

    // A screen that isn't shown any more changes nothing; Back from the Receiver's Bop page leads to the first screen at
    // rest with an empty box.
    box.closedClaimedLink(claimedLink(reads, saved: false))
    #expect(box.state == .received)
    box.closedClaimedLink(opening)
    #expect(box.state == .ready)
    #expect(box.claimed == nil)
    #expect(box.label == nil)
}
