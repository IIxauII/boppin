import Foundation
import Observation
import Synchronization

/// The Share card: the small card the Share entry shows over the music app while it makes the bop for what was
/// shared, or says why it can't. Once the bop is made it hands over to the Second share sheet, which holds the short
/// link alone, so a chat shows boppin's link preview. The rest of the boppin app never opens.
@MainActor @Observable
public final class ShareCard {
    public enum State: Equatable, Sendable {
        case bopping
        /// Still bopping after `takingAWhileAfter`: the music app is taking a while.
        case takingAWhile
        case refused(Refusal)
        case handingOver(HandOver)

        public var refusal: Refusal? {
            if case .refused(let refusal) = self { refusal } else { nil }
        }

        public var handOver: HandOver? {
            if case .handingOver(let handOver) = self { handOver } else { nil }
        }
    }

    public struct HandOver: Equatable, Sendable {
        /// What the Second share sheet shares, with nothing beside it: never the website's `?made=1`.
        public let link: URL
        public let title: String
        public let artist: String

        public init(_ bop: Bop) {
            link = PassOn(bop).link
            title = bop.title
            artist = bop.artist
        }

        public init(link: URL, title: String, artist: String) {
            self.link = link
            self.title = title
            self.artist = artist
        }

        /// The Second share sheet's header, over the link's host, worded as the Bop page's.
        public var header: String {
            PassOn.header(title: title, artist: artist)
        }
    }

    public typealias Sleep = @Sendable (Duration) async throws -> Void

    /// When a wait starts saying the music app is taking a while, and when it gives up with the music app not
    /// answering (#53), so a person is never stuck.
    public nonisolated static let takingAWhileAfter = Duration.seconds(2)
    public nonisolated static let givesUpAfter = Duration.seconds(15)

    public private(set) var state = State.bopping

    private let makeBop: @Sendable (String) async -> PasteOutcome
    private let sleep: Sleep
    /// What was shared, for Try again; never logged, and gone with the Share card.
    private var shared: String?
    private var asking = false

    public init(api: BoppinAPI, sleep: @escaping Sleep = { try await Task.sleep(for: $0) }) {
        makeBop = { text in await api.makeBop(from: text) }
        self.sleep = sleep
    }

    /// Only where trying again can help, as the refusal's `canRetry` says: a music app that didn't answer, no connection.
    public var canTryAgain: Bool {
        state.refusal?.canRetry ?? false
    }

    /// What a refusal says on the Share card: its own text alone. Its "Paste a … song link" would make no sense in
    /// a share sheet, which has nothing to paste into.
    public nonisolated static func says(_ refusal: Refusal, locale: Locale = .current) -> String {
        Texts.says(refusal, locale: locale, withHint: false)
    }

    /// Makes the bop for `shared` as it came. The text is never logged: shared text often names the sharer.
    public func bop(_ shared: String) async {
        guard !asking else { return }
        asking = true
        defer { asking = false }
        self.shared = shared
        state = .bopping
        switch await answerOrGiveUp(shared) {
        case .made(let bop, _):
            state = .handingOver(HandOver(bop))
        case .refused(let refusal):
            state = .refused(refusal)
        }
    }

    public func tryAgain() async {
        guard canTryAgain, let shared else { return }
        await bop(shared)
    }

    private enum Step: Sendable {
        case answered(PasteOutcome)
        case takingAWhile
        case gaveUp
        case cancelled
    }

    private func answerOrGiveUp(_ shared: String) async -> PasteOutcome {
        let makeBop = makeBop, sleep = sleep
        // The request runs outside the group, which waits for each of its tasks to end: a cancelled request can
        // take its time to stop (iOS 26 did), and giving up at 15 s must not wait for it.
        let answer = Answer()
        let request = Task { answer.give(await makeBop(shared)) }
        defer { request.cancel() }
        return await withTaskGroup(of: Step.self) { group in
            group.addTask { await answer.wait().map(Step.answered) ?? .cancelled }
            group.addTask { await Self.step(.takingAWhile, after: Self.takingAWhileAfter, sleep: sleep) }
            group.addTask { await Self.step(.gaveUp, after: Self.givesUpAfter, sleep: sleep) }
            while let step = await group.next() {
                switch step {
                case .takingAWhile:
                    state = .takingAWhile
                case .answered(let outcome):
                    group.cancelAll()
                    return outcome
                case .gaveUp:
                    // The request is cancelled on the way out: an answer after giving up is never shown. Giving up
                    // says what an answer that isn't boppin's says: the music app isn't answering.
                    group.cancelAll()
                    return .refused(.notBoppinsAnswer)
                case .cancelled:
                    continue
                }
            }
            return .refused(.notBoppinsAnswer)
        }
    }

    private nonisolated static func step(_ step: Step, after wait: Duration, sleep: Sleep) async -> Step {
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
