import Foundation
import Observation

/// The Share card: the small card the Share entry shows over the music app while it makes the bop for what was
/// shared, or says why it can't. Once the bop is made it hands over to the Second share sheet, which holds the short
/// link alone, so a chat shows boppin's link preview. The rest of the boppin app never opens.
@MainActor @Observable
public final class ShareCard {
    public enum State: Equatable, Sendable {
        /// Shows no words, so every wait looks alike.
        case bopping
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
        /// Where the music app keeps the bop's cover, for the Second share sheet's link metadata (`cover(of:)`).
        public let cover: URL?

        public init(_ bop: Bop) {
            link = PassOn(bop).link
            title = bop.title
            artist = bop.artist
            cover = bop.cover
        }

        public init(link: URL, title: String, artist: String, cover: URL? = nil) {
            self.link = link
            self.title = title
            self.artist = artist
            self.cover = cover
        }

        /// The Second share sheet's header, over the link's host, worded as the Bop page's.
        public var header: String {
            PassOn.header(title: title, artist: artist)
        }
    }

    public typealias Sleep = @Sendable (Duration) async throws -> Void
    public typealias FetchCover = @Sendable (URL) async throws -> Data

    /// How long the Second share sheet waits for the cover, counted from the hand-over. The card's slide-out takes
    /// half of it; nothing of boppin's shows for the rest, and Close can't be tapped.
    public nonisolated static let coverWait = Duration.seconds(Look.Times.secondShareSheetCover)

    public private(set) var state = State.bopping
    /// Everything a screen reader has been told of the waits, in order: "bopping" at a wait's start, that a music app
    /// is taking a while (`BopWait`), and how it ended: a refusal's reason, or Try again where no answer came.
    /// The card shows none of the wait's words, so it announces each as it comes.
    public private(set) var told: [PasteBox.Told] = []

    private let makeBop: @Sendable (String) async -> PasteOutcome
    private let sleep: Sleep
    private let fetchCover: FetchCover
    /// What was shared, for Try again; never logged, and gone with the Share card.
    private var shared: String?
    private var asking = false

    public init(
        api: BoppinAPI,
        sleep: @escaping Sleep = { try await Task.sleep(for: $0) },
        fetchCover: @escaping FetchCover = { try await URLSession.shared.data(from: $0).0 }
    ) {
        makeBop = { text in await api.makeBop(from: text) }
        self.sleep = sleep
        self.fetchCover = fetchCover
    }

    /// Only where trying again can help, as the refusal's `canRetry` says: a music app that didn't answer, no connection.
    public var canTryAgain: Bool {
        state.refusal?.canRetry ?? false
    }

    /// A refusal's words alone: the wait's are only told (`told`), and no answer has none, only Try again.
    public func words(locale: Locale = .current) -> String? {
        state.refusal.flatMap { $0.isNoAnswer ? nil : Self.says($0, locale: locale) }
    }

    /// What was shared is taken when it holds more than white space and the Paste box would take it
    /// (`../libs/paste/cases/longest-paste.json`); otherwise the entry ends with no card and no message.
    public nonisolated static func takes(_ shared: String) -> Bool {
        !shared.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && PasteBoxRules.fits(shared)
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
        told.append(.bopping)
        let outcome = await BopWait.answerOrGiveUp(shared, makeBop: makeBop, sleep: sleep) {
            told.append(.takingAWhile)
        }
        switch outcome ?? BopWait.gaveUp {
        case .made(let bop, _):
            state = .handingOver(HandOver(bop))
        case .refused(let refusal):
            state = .refused(refusal)
            // Without `pasteInstead`, as `words` shows it: a share sheet has nothing to paste into.
            told.append(.ended(by: Refusal(code: refusal.code, values: refusal.values, canRetry: refusal.canRetry)))
        }
    }

    /// The hand-over's cover, for the Second share sheet's link metadata: Messages sends that metadata as it is and
    /// never reads boppin.de's preview, whose picture is the cover. Nil when the bop has none, or its music app's
    /// server fails or takes longer than `coverWait`: the sheet then goes without it rather than keep the person waiting.
    public func cover(of handOver: HandOver) async -> Data? {
        guard let url = handOver.cover else { return nil }
        let fetchCover = fetchCover
        let sleep = sleep
        let wait = Self.coverWait
        // Outside the group, as the bop's request is (`BopWait`): a cancelled download can take its time to stop.
        let answer = Answer<Data?>()
        let download = Task { answer.give(try? await fetchCover(url)) }
        defer { download.cancel() }
        return await withTaskGroup(of: Data?.self) { group in
            group.addTask { await answer.wait() ?? nil }
            group.addTask {
                _ = try? await sleep(wait)
                return nil
            }
            let first = await group.next() ?? nil
            group.cancelAll()
            return first
        }
    }

    public func tryAgain() async {
        guard canTryAgain, let shared else { return }
        await bop(shared)
    }
}
