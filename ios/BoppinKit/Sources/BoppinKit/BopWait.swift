import Foundation
import Synchronization

/// The clock on a wait for a bop, the Share card's, the Paste box's and a Claimed link's alike
/// (`../libs/paste/cases/the-wait.json`): a screen reader hears it is taking a while 2 s in, and the wait gives up at
/// 10 s (#411), so a person is never stuck. The request's own limit is longer: its answer after the give-up is dropped.
enum BopWait {
    static let takingAWhileAfter = Duration.seconds(Look.Rules.takingAWhile)
    static let givesUpAfter = Duration.seconds(Look.Rules.giveUp)

    /// Giving up says what an answer that isn't boppin's says: the music app isn't answering, and trying again can help.
    static let gaveUp = PasteOutcome.refused(.notBoppinsAnswer)

    private enum Step<Outcome: Sendable>: Sendable {
        case answered(Outcome)
        case takingAWhile
        case gaveUp
        case cancelled
    }

    /// `makeBop`'s answer for `text`, or `gaveUp` at 10 s, calling `takingAWhile` 2 s in if no answer came by then.
    /// Nil once the task waiting is cancelled, such as when a newer wait took its place.
    @MainActor static func answerOrGiveUp(
        _ text: String,
        makeBop: @escaping @Sendable (String) async -> PasteOutcome,
        sleep: @escaping ShareCard.Sleep,
        takingAWhile: @MainActor () -> Void
    ) async -> PasteOutcome? {
        await answerOrGiveUp(asking: { await makeBop(text) }, gaveUp: gaveUp, sleep: sleep, takingAWhile: takingAWhile)
    }

    /// `ask`'s answer, or `gaveUp` at 10 s, calling `takingAWhile` 2 s in if no answer came by then. Nil once the task
    /// waiting is cancelled.
    @MainActor static func answerOrGiveUp<Outcome: Sendable>(
        asking ask: @escaping @Sendable () async -> Outcome,
        gaveUp: Outcome,
        sleep: @escaping ShareCard.Sleep,
        takingAWhile: @MainActor () -> Void
    ) async -> Outcome? {
        // The request runs outside the group, which waits for each of its tasks to end: a cancelled request can
        // take its time to stop (iOS 26 did), and giving up at 10 s must not wait for it.
        let answer = Answer<Outcome>()
        let request = Task { answer.give(await ask()) }
        defer { request.cancel() }
        return await withTaskGroup(of: Step<Outcome>.self) { group in
            group.addTask { await answer.wait().map { Step<Outcome>.answered($0) } ?? Step<Outcome>.cancelled }
            group.addTask { await Self.step(Step<Outcome>.takingAWhile, after: Self.takingAWhileAfter, sleep: sleep) }
            group.addTask { await Self.step(Step<Outcome>.gaveUp, after: Self.givesUpAfter, sleep: sleep) }
            while let step = await group.next() {
                switch step {
                case .takingAWhile:
                    takingAWhile()
                case .answered(let outcome):
                    group.cancelAll()
                    return outcome
                case .gaveUp:
                    // The request is cancelled on the way out: an answer after giving up is never shown.
                    group.cancelAll()
                    return gaveUp
                case .cancelled:
                    continue
                }
            }
            return nil
        }
    }

    private static func step<Outcome: Sendable>(_ step: Step<Outcome>, after wait: Duration, sleep: ShareCard.Sleep) async -> Step<Outcome> {
        do {
            try await sleep(wait)
            return step
        } catch {
            return .cancelled
        }
    }
}

/// The request's answer, handed from its own task to whoever waits: a wait cancelled before the answer ends at once,
/// with nil.
final class Answer<Outcome: Sendable>: Sendable {
    private enum Held {
        case nothing
        case waiting(CheckedContinuation<Outcome?, Never>)
        case given(Outcome)
        case taken
    }

    private let held = Mutex(Held.nothing)

    func give(_ outcome: Outcome) {
        let waiting = held.withLock { held -> CheckedContinuation<Outcome?, Never>? in
            switch held {
            case .nothing:
                held = .given(outcome)
                return nil
            case .waiting(let waiting):
                held = .taken
                return waiting
            case .given, .taken:
                return nil
            }
        }
        waiting?.resume(returning: outcome)
    }

    func wait() async -> Outcome? {
        await withTaskCancellationHandler {
            await withCheckedContinuation { (waiting: CheckedContinuation<Outcome?, Never>) in
                let now = held.withLock { held -> Outcome?? in
                    switch held {
                    case .nothing:
                        held = .waiting(waiting)
                        return .none
                    case .given(let outcome):
                        held = .taken
                        return .some(outcome)
                    case .waiting, .taken:
                        return .some(nil)
                    }
                }
                if let now { waiting.resume(returning: now) }
            }
        } onCancel: {
            let waiting = held.withLock { held -> CheckedContinuation<Outcome?, Never>? in
                defer { held = .taken }
                if case .waiting(let waiting) = held { return waiting }
                return nil
            }
            waiting?.resume(returning: nil)
        }
    }
}
