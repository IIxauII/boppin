import Foundation
import Synchronization

enum BopWait {
    static let takingAWhileAfter = Duration.seconds(Look.Rules.takingAWhile)
    static let givesUpAfter = Duration.seconds(Look.Rules.giveUp)

    /// Not `noConnection`, which shows no text: here the music app isn't answering, and trying again can help.
    static let gaveUp = PasteOutcome.refused(.notBoppinsAnswer)

    private enum Step<Outcome: Sendable>: Sendable {
        case answered(Outcome)
        case takingAWhile
        case gaveUp
        case cancelled
    }

    @MainActor static func answerOrGiveUp(
        _ text: String,
        makeBop: @escaping @Sendable (String) async -> PasteOutcome,
        sleep: @escaping ShareCard.Sleep,
        takingAWhile: @MainActor () -> Void
    ) async -> PasteOutcome? {
        await answerOrGiveUp(asking: { await makeBop(text) }, gaveUp: gaveUp, sleep: sleep, takingAWhile: takingAWhile)
    }

    @MainActor static func answerOrGiveUp<Outcome: Sendable>(
        asking ask: @escaping @Sendable () async -> Outcome,
        gaveUp: Outcome,
        sleep: @escaping ShareCard.Sleep,
        takingAWhile: @MainActor () -> Void
    ) async -> Outcome? {
        // Outside the group, which waits for each of its tasks to end: a cancelled request can take its time to stop
        // (iOS 26 did), and giving up must not wait for it.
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
                    group.cancelAll()
                    return gaveUp
                case .cancelled:
                    continue
                }
            }
            return nil
        }
    }

    private static func step<Outcome: Sendable>(_ step: Step<Outcome>, after wait: Duration, sleep: ShareCard.Sleep)
        async -> Step<Outcome>
    {
        do {
            try await sleep(wait)
            return step
        } catch {
            return .cancelled
        }
    }
}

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
