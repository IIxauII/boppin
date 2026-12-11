import Foundation
import Synchronization

/// The clock on a wait for a bop, the Share card's and the Paste box's alike (`../libs/paste/cases/the-wait.json`): a
/// screen reader hears the music app is taking a while 2 s in, and the wait gives up at 15 s, so a person is never
/// stuck. The request's own limit stays under it.
enum BopWait {
    static let takingAWhileAfter = Duration.seconds(2)
    static let givesUpAfter = Duration.seconds(15)

    /// Giving up says what an answer that isn't boppin's says: the music app isn't answering, and trying again can help.
    static let gaveUp = PasteOutcome.refused(.notBoppinsAnswer)

    private enum Step: Sendable {
        case answered(PasteOutcome)
        case takingAWhile
        case gaveUp
        case cancelled
    }

    /// `makeBop`'s answer for `text`, or `gaveUp` at 15 s, calling `takingAWhile` 2 s in if no answer came by then.
    /// Nil once the task waiting is cancelled, such as when a newer wait took its place.
    @MainActor static func answerOrGiveUp(
        _ text: String,
        makeBop: @escaping @Sendable (String) async -> PasteOutcome,
        sleep: @escaping ShareCard.Sleep,
        takingAWhile: @MainActor () -> Void
    ) async -> PasteOutcome? {
        // The request runs outside the group, which waits for each of its tasks to end: a cancelled request can
        // take its time to stop (iOS 26 did), and giving up at 15 s must not wait for it.
        let answer = Answer()
        let request = Task { answer.give(await makeBop(text)) }
        defer { request.cancel() }
        return await withTaskGroup(of: Step.self) { group in
            group.addTask { await answer.wait().map(Step.answered) ?? .cancelled }
            group.addTask { await Self.step(.takingAWhile, after: Self.takingAWhileAfter, sleep: sleep) }
            group.addTask { await Self.step(.gaveUp, after: Self.givesUpAfter, sleep: sleep) }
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

    private static func step(_ step: Step, after wait: Duration, sleep: ShareCard.Sleep) async -> Step {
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
private final class Answer: Sendable {
    private enum Held {
        case nothing
        case waiting(CheckedContinuation<PasteOutcome?, Never>)
        case given(PasteOutcome)
        case taken
    }

    private let held = Mutex(Held.nothing)

    func give(_ outcome: PasteOutcome) {
        let waiting = held.withLock { held -> CheckedContinuation<PasteOutcome?, Never>? in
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

    func wait() async -> PasteOutcome? {
        await withTaskCancellationHandler {
            await withCheckedContinuation { (waiting: CheckedContinuation<PasteOutcome?, Never>) in
                let now = held.withLock { held -> PasteOutcome?? in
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
            let waiting = held.withLock { held -> CheckedContinuation<PasteOutcome?, Never>? in
                defer { held = .taken }
                if case .waiting(let waiting) = held { return waiting }
                return nil
            }
            waiting?.resume(returning: nil)
        }
    }
}
