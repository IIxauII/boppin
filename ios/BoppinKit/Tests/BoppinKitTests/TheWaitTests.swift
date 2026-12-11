import BoppinKit
import Foundation
import Synchronization
import Testing

// A paste's wait in the Paste box, by the test's own clock (`Moments`), against the saved answers.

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
@MainActor private func started(_ number: Int, at start: Duration, _ requests: Requests, _ moments: Moments) async -> Bool {
    await eventually {
        requests.texts.count == number && moments.waiting.contains(start + .seconds(2)) && moments.waiting.contains(start + .seconds(15))
    }
}

/// Lets time pass to `time` one clock at a time, each telling the screen reader one thing (the line at 2 s, or the
/// give-up), so two that fall due together come in their order.
@MainActor private func pass(to time: Duration, _ box: PasteBox, _ moments: Moments) async {
    while let next = moments.waiting.first, next <= time {
        let told = box.told.count
        let due = moments.waiting.filter { $0 == next }.count
        moments.pass(to: next)
        #expect(await eventually { box.told.count == told + due }, "nothing told at \(next)")
    }
    moments.pass(to: time)
}

private struct WaitCases: Decodable {
    struct Then: Decodable {
        let atS: Double
        let comes: String
        let to: Int?
    }

    struct Case: Decodable {
        let starts: String?
        let then: [Then]
        let atS: Double
        let `is`: String
        let box: String?
        let ink: String?
        let asksFor: String?
        let note: String?
        let tryAgain: Bool
        let told: [String]
        let turnsPerMinute: Double

        var holds: Holds {
            Holds(is: `is`, box: box, ink: ink, asksFor: asksFor, note: note, tryAgain: tryAgain, told: told, turnsPerMinute: turnsPerMinute)
        }

        var says: String {
            let events = then.map { event in
                ", \(event.comes)\(event.to.map { wait in " to wait \(wait)" } ?? "") at \(event.atS) s"
            }
            return "\(starts ?? "no wait")\(events.joined()), at \(atS) s"
        }
    }

    let cases: [Case]
}

/// What holds at a moment, in the rule cases' words.
private struct Holds: Equatable, CustomStringConvertible {
    let `is`: String
    let box: String?
    let ink: String?
    let asksFor: String?
    let note: String?
    let tryAgain: Bool
    let told: [String]
    let turnsPerMinute: Double

    var description: String {
        "\(`is`), box \(box ?? "-") in \(ink ?? "-") ink, asks for \(asksFor ?? "-"), note \(note ?? "-"), Try again \(tryAgain), told \(told), \(turnsPerMinute) turns a minute"
    }
}

/// The texts a case's words stand for.
private enum Words {
    static let paste = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
    static let newerPaste = "https://www.deezer.com/track/908604612"
    static let typedWords = "never gonna"
    static let pick = "https://music.apple.com/de/album/x/1559885420?i=1559885421"
    /// The paste with its last letter taken away, as a person types.
    static let changedText = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQ"

    static func named(_ text: String) -> String {
        [paste: "the paste", newerPaste: "the newer paste", typedWords: "the typed words", pick: "the pick", changedText: "the changed text"][text] ?? text
    }
}

/// A refusal in the rule cases' words: the give-up's, or any other's own reason.
private func named(_ refusal: Refusal) -> String {
    refusal == .notBoppinsAnswer ? "musicAppNotAnswering" : "the reason"
}

/// The iOS boppin app follows the cases of a paste and a pick: a Claimed link's wait isn't built on the rule yet, and
/// a paste's wait has no Back here, only the Bop page's.
private func followedHere(_ rule: WaitCases.Case) -> Bool {
    guard rule.starts == nil || rule.starts == "paste" || rule.starts == "pick" else { return false }
    let back = rule.then.firstIndex { $0.comes == "Back" }
    let bop = rule.then.firstIndex { $0.comes == "the bop" }
    guard let back else { return true }
    return bop.map { $0 < back } ?? false
}

/// The rule cases boppin.de's wait is tested against, run through the Paste box with its requests answered by the
/// saved answers at the cases' moments.
@MainActor @Test(.timeLimit(.minutes(2))) func aPastesWaitFollowsTheWaitsRuleCases() async throws {
    let file = Answers.libs.appending(path: "paste/cases/the-wait.json")
    let cases = try JSONDecoder().decode(WaitCases.self, from: Data(contentsOf: file)).cases.filter(followedHere)
    #expect(cases.count > 30)
    let bop = try await outcome("bop/answers/saved/v1/bops/new-song.json")
    let refusal = try await outcome("paste/answers/saved/v1/bops/not-a-song.json")
    let retryable = try await outcome("paste/answers/saved/v1/bops/look-failed.json")
    guard case .refused(let notASong) = refusal, !notASong.canRetry, case .refused(let lookFailed) = retryable, lookFailed.canRetry else {
        Issue.record("the saved refusals aren't one that can't be tried again and one that can")
        return
    }

    for rule in cases {
        let requests = Requests()
        let moments = Moments()
        let box = pasteBox(requests, moments)
        var tapped = false
        defer { requests.answerAll(with: refusal) }

        switch rule.starts {
        case "paste":
            box.text = Words.paste
            Task { await box.changed(from: "", to: Words.paste) }
            #expect(await started(1, at: .zero, requests, moments), "\(rule.says): the paste started no wait")
        case "pick":
            box.text = Words.typedWords
            Task { await box.pick(Words.pick) }
            #expect(await started(1, at: .zero, requests, moments), "\(rule.says): the pick started no wait")
        default:
            break
        }

        for event in rule.then {
            let now = at(event.atS)
            await pass(to: now, box, moments)
            switch event.comes {
            case "the bop", "a refusal", "a refusal that can be tried again":
                let number = event.to ?? requests.texts.count
                let live = number == requests.texts.count && box.state == .bopping
                requests.answer(number, with: event.comes == "the bop" ? bop : event.comes == "a refusal" ? refusal : retryable)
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
                    #expect(await started(requests.texts.count + 1, at: now, requests, moments), "\(rule.says): Try again started no wait")
                }
            case "a change to the box":
                let old = box.text
                box.text = Words.changedText
                await box.changed(from: old, to: Words.changedText)
            case "a newer paste":
                let old = box.text
                box.text = Words.newerPaste
                Task { await box.changed(from: old, to: Words.newerPaste) }
                #expect(await started(requests.texts.count + 1, at: now, requests, moments), "\(rule.says): the newer paste started no wait")
            case "Back":
                box.leftBopPage()
            case "a tap on the record":
                tapped.toggle()
            default:
                Issue.record("\(rule.says): no way to make \(event.comes) come")
            }
        }
        await pass(to: at(rule.atS), box, moments)

        let waiting = box.state == .bopping
        let state = switch box.state {
        case .ready: "at rest"
        case .bopping: "waiting"
        case .refused: "refused"
        case .made: "landed"
        }
        let shown: String? = box.state.made != nil ? nil : box.text.isEmpty ? "nothing" : Words.named(box.text)
        let holds = Holds(
            is: state,
            box: shown,
            ink: shown == nil || shown == "nothing" ? nil : waiting ? "grey" : "full",
            asksFor: waiting ? requests.texts.last.map(Words.named) : nil,
            note: box.state.refusal.map(named),
            tryAgain: box.canTryAgain,
            told: box.told.map { told in
                switch told {
                case .bopping: "pasteBoxBopping"
                case .takingAWhile: "takingAWhile"
                case .refused(let refusal): named(refusal)
                }
            },
            turnsPerMinute: Turntable.turnsPerMinute(waiting: waiting, tapped: tapped)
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

@MainActor @Test func aSlowMusicAppIsToldAt2sAndGivenUpOnAt15sWithTryAgainAndItsLateBopIsDropped() async throws {
    let moments = Moments()
    let box = PasteBox(api: try api(answering: "bop/answers/by-hand/v1/bops/answers-after-20-s.json", after: .seconds(20), on: moments), sleep: moments.sleep)
    box.text = Words.paste
    let wait = Task { await box.changed(from: "", to: Words.paste) }
    #expect(await eventually { moments.waiting == [.seconds(2), .seconds(15), .seconds(20)] })
    #expect(box.state == .bopping)
    #expect(box.told == [.bopping])

    moments.pass(to: .milliseconds(1999))
    #expect(box.told == [.bopping])
    moments.pass(to: .seconds(2))
    #expect(await eventually { box.told == [.bopping, .takingAWhile] })
    moments.pass(to: .milliseconds(14999))
    #expect(box.state == .bopping)
    moments.pass(to: .seconds(15))
    await wait.value
    #expect(box.state == .refused(.notBoppinsAnswer))
    #expect(box.canTryAgain)
    #expect(box.text == Words.paste)
    #expect(box.told == [.bopping, .takingAWhile, .refused(.notBoppinsAnswer)])
    #expect(Texts.says(.notBoppinsAnswer, locale: english) == "A music service isn't answering right now. Try again in a minute.")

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

    moments.pass(to: .seconds(2))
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
    #expect(moments.waiting == [.seconds(3), .seconds(16)])
    moments.pass(to: .seconds(2))
    #expect(box.told == [.bopping, .bopping])

    requests.answer(2, with: try await outcome("bop/answers/saved/v1/bops/new-song.json"))
    await arrival.value
    #expect(box.state.made != nil)
    #expect(box.told == [.bopping, .bopping])
}

@Test(arguments: [
    (english, "bopping", "A music app is taking a while.", "A music service isn't answering right now. Try again in a minute."),
    (german, "bopping", "Eine Musik-App braucht gerade etwas länger.", "Ein Musikdienst antwortet gerade nicht. Versuch es in einer Minute noch mal."),
])
func aScreenReaderIsToldTheWaitInTheDevicesLanguage(locale: Locale, bopping: String, takingAWhile: String, gaveUp: String) {
    #expect(Texts.spoken(.bopping, locale: locale) == bopping)
    #expect(Texts.spoken(.takingAWhile, locale: locale) == takingAWhile)
    #expect(Texts.spoken(.refused(.notBoppinsAnswer), locale: locale) == gaveUp)
}
