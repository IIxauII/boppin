import Foundation
import Observation
import Synchronization
import UniformTypeIdentifiers

/// The Share entry: "boppin" in a music app's share sheet. It makes the bop for what was shared and hands the
/// Second share sheet the short link alone, so a chat shows boppin's link preview. The rest of the boppin app
/// never opens.
@MainActor @Observable
public final class ShareEntry {
    public enum State: Equatable, Sendable {
        case bopping
        /// Still bopping after `takingAWhileAfter`: the music app is taking a while.
        case takingAWhile
        case refused(Refusal)
        /// The Second share sheet opens with this link and nothing beside it: never the website's `?made=1`.
        case handingOver(URL)

        public var refusal: Refusal? {
            if case .refused(let refusal) = self { refusal } else { nil }
        }
    }

    public typealias Sleep = @Sendable (Duration) async throws -> Void

    /// When a wait starts saying the music app is taking a while, and when it gives up with the music app not
    /// answering (#53), so a person is never stuck.
    public nonisolated static let takingAWhileAfter = Duration.seconds(2)
    public nonisolated static let givesUpAfter = Duration.seconds(15)

    public private(set) var state = State.bopping
    /// PROTOTYPE for #244, never merged: the bop that was made, for the Second share sheet's header to name its song.
    public private(set) var made: Bop?

    private let makeBop: @Sendable (String) async -> PasteOutcome
    private let sleep: Sleep
    /// What was shared, for Try again; never logged, and gone with the Share entry.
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

    /// What a refusal says in the Share entry: its own text alone. Its "Paste a … song link" would make no sense in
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
            made = bop
            state = .handingOver(PassOn(bop).link)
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

/// What a share sheet hands the Share entry, as the one text `POST /api/v1/bops` takes.
public enum SharedText {
    /// Most music apps share a text with one link in it, some the link alone, some a text and the link side by
    /// side (#53). A text with a link goes as it came; else the link; else the text, for the Worker to answer.
    public static func pick(texts: [String], links: [URL]) -> String {
        if let text = texts.first(where: { PasteBoxRules.onArrival($0, arrived: .pasted) == .bop }) { return text }
        if let link = links.first { return link.absoluteString }
        return texts.first { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty } ?? ""
    }

    /// Reads the share sheet's items and calls `done` once with `pick`'s text, on any queue.
    // A callback, not async: NSItemProvider calls back on a queue of its own, and a closure made on the main actor
    // would be taken for the main actor's and stop the extension there under Swift 6's checks.
    public static func read(_ items: [NSExtensionItem], done: @escaping @Sendable (String) -> Void) {
        let found = Found()
        let group = DispatchGroup()
        var order = 0
        for item in items {
            if let text = item.attributedContentText?.string {
                found.add(.text(text), at: order)
                order += 1
            }
            for provider in item.attachments ?? [] {
                let at = order
                order += 1
                let load: (String, @escaping @Sendable ((any NSSecureCoding)?) -> Piece?) -> Void = { type, piece in
                    group.enter()
                    provider.loadItem(forTypeIdentifier: type, options: nil) { item, _ in
                        if let piece = piece(item) { found.add(piece, at: at) }
                        group.leave()
                    }
                }
                if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
                    load(UTType.url.identifier) { link(in: $0).map(Piece.link) }
                } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
                    load(UTType.plainText.identifier) { text(in: $0).map(Piece.text) }
                }
            }
        }
        group.notify(queue: .global()) {
            let pieces = found.inOrder
            done(pick(
                texts: pieces.compactMap { if case .text(let text) = $0 { text } else { nil } },
                links: pieces.compactMap { if case .link(let link) = $0 { link } else { nil } }
            ))
        }
    }

    private static func link(in item: (any NSSecureCoding)?) -> URL? {
        let link: URL? = switch item {
        case let url as URL: url
        case let data as Data: URL(dataRepresentation: data, relativeTo: nil)
        case let string as String: URL(string: string)
        default: nil
        }
        // A file is no song link.
        return link.flatMap { $0.isFileURL ? nil : $0 }
    }

    private static func text(in item: (any NSSecureCoding)?) -> String? {
        switch item {
        case let string as String: string
        case let data as Data: String(data: data, encoding: .utf8)
        case let url as URL: url.absoluteString
        default: nil
        }
    }

    fileprivate enum Piece: Sendable {
        case text(String)
        case link(URL)
    }

    fileprivate final class Found: Sendable {
        private let pieces = Mutex<[Int: Piece]>([:])

        func add(_ piece: Piece, at order: Int) {
            pieces.withLock { $0[order] = piece }
        }

        var inOrder: [Piece] {
            pieces.withLock { pieces in pieces.keys.sorted().compactMap { pieces[$0] } }
        }
    }
}
