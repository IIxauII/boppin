import Foundation
import Observation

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

        /// The Second share sheet's header, over the link's host. The system cuts a long one off.
        public var header: String {
            "\(title) · \(artist)"
        }
    }

    public typealias Sleep = @Sendable (Duration) async throws -> Void

    /// When a wait starts saying the music app is taking a while, and when it gives up with the music app not
    /// answering, so a person is never stuck: the Paste box's clock (`BopWait`).
    public nonisolated static let takingAWhileAfter = BopWait.takingAWhileAfter
    public nonisolated static let givesUpAfter = BopWait.givesUpAfter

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
        let outcome = await BopWait.answerOrGiveUp(shared, makeBop: makeBop, sleep: sleep) { state = .takingAWhile }
        switch outcome ?? BopWait.gaveUp {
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
}
