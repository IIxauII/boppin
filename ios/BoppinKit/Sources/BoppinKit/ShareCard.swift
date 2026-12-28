import Foundation
import Observation

@MainActor @Observable
public final class ShareCard: OnTheShareCard {
    public enum State: Equatable, Sendable {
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
        public let link: URL
        public let title: String
        public let artist: String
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

        public var header: String {
            PassOn.header(title: title, artist: artist)
        }
    }

    public typealias Sleep = @Sendable (Duration) async throws -> Void
    public typealias FetchCover = @Sendable (URL) async throws -> Data

    /// Short, because nothing of boppin's shows once the card has slid out.
    public nonisolated static let coverWait = Duration.seconds(Look.Times.secondShareSheetCover)
    public nonisolated static let maxCoverBytes = 5 * 1024 * 1024

    public private(set) var state = State.bopping
    public private(set) var told: [PasteBox.Told] = []

    private let makeBop: @Sendable (String) async -> PasteOutcome
    private let sleep: Sleep
    private let fetchCover: FetchCover
    private var shared: String?
    private var asking = false

    public init(
        api: BoppinAPI,
        sleep: @escaping Sleep = { try await Task.sleep(for: $0) },
        fetchCover: @escaping FetchCover = { url in
            try await ShareCard.downloadCover(from: url)
        }
    ) {
        makeBop = { text in await api.makeBop(from: text) }
        self.sleep = sleep
        self.fetchCover = fetchCover
    }

    public nonisolated static func downloadCover(from url: URL, session: URLSession = .shared) async throws -> Data {
        guard url.isHTTPS else { throw URLError(.badURL) }
        let (data, response) = try await session.data(from: url)
        try checkCoverSize(data: data, response: response)
        return data
    }

    nonisolated static func checkCoverSize(data: Data, response: URLResponse) throws {
        if response.expectedContentLength > Int64(maxCoverBytes) || data.count > maxCoverBytes {
            throw URLError(.dataLengthExceedsMaximum)
        }
    }

    public var refusal: Refusal? {
        state.refusal
    }

    public nonisolated static func takes(_ shared: String) -> Bool {
        !shared.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && PasteBoxRules.fits(shared)
    }

    /// Without the hint, as a share sheet has nothing to paste into.
    public nonisolated static func says(_ refusal: Refusal, locale: Locale = .current) -> String {
        Texts.says(refusal, locale: locale, withHint: false)
    }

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
            told.append(.endedOnTheShareCard(by: refusal))
        }
    }

    public func cover(of handOver: HandOver) async -> Data? {
        guard let url = handOver.cover, url.isHTTPS else { return nil }
        let fetchCover = fetchCover
        let sleep = sleep
        let wait = Self.coverWait
        // Outside the group, which would wait for a cancelled download that takes its time to stop.
        let answer = Answer<Data?>()
        let download = Task {
            guard let data = try? await fetchCover(url), data.count <= Self.maxCoverBytes else {
                answer.give(nil)
                return
            }
            answer.give(data)
        }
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
