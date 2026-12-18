import Foundation
import Observation

/// A real link a look found, as the Live links socket sends it: the music app by `id`, as a bop names it.
public struct LiveLink: Decodable, Equatable, Hashable, Sendable {
    public let id: String
    /// As it came: the rule, not the decoding, turns away one that doesn't open an https address.
    public let url: String

    public init(id: String, url: String) {
        self.id = id
        self.url = url
    }
}

/// A message on `GET /api/v1/bops/<id>/live` (`../libs/bop/answers/README.md`): the real links so far when the
/// socket opens (`snapshot`), each new one as a look finds it (`link`), then the look's end (`done`).
public enum LiveMessage: Equatable, Sendable {
    case links([LiveLink])
    case done

    /// Nil for a message the boppin app doesn't know, such as a type a newer Worker sends: it is passed by.
    public init?(json: Data) {
        guard let read = try? JSONDecoder().decode(Read.self, from: json) else { return nil }
        switch read.type {
        case "snapshot", "link":
            guard let links = read.links else { return nil }
            self = .links(links.compactMap(\.link))
        case "done":
            self = .done
        default:
            return nil
        }
    }

    private struct Read: Decodable {
        let type: String
        let links: [LinkOrNot]?
    }

    // One link that doesn't read is dropped rather than the message, as boppin.de passes it by.
    private struct LinkOrNot: Decodable {
        let link: LiveLink?

        init(from decoder: any Decoder) throws {
            link = try? LiveLink(from: decoder)
        }
    }
}

/// The Live links rule boppin.de's bop page follows (`../libs/bop/cases/live-links.json`, `bopPageRules` in
/// `../website/src/bop-page-rules.ts`). Times are seconds since the page started loading.
public struct LiveLinks: Equatable, Sendable {
    public static let listenFor: TimeInterval = Look.Rules.liveLinksFor

    public private(set) var bop: Bop
    public private(set) var doneAt: TimeInterval?

    public init(_ bop: Bop) {
        self.bop = bop
    }

    public var stopsListeningAt: TimeInterval {
        min(doneAt ?? Self.listenFor, Self.listenFor)
    }

    public func listening(at time: TimeInterval) -> Bool {
        time < stopsListeningAt
    }

    /// Coming back to boppin while the page still listens asks once for the links found meanwhile; a page that stopped
    /// listening asks nothing.
    public func asks(onComingBackAt time: TimeInterval) -> Bool {
        listening(at: time)
    }

    /// The links found meanwhile, as the bop's read answers on coming back. Returns the real links that replaced a
    /// search link.
    @discardableResult
    public mutating func caughtUp(with musicApps: [MusicAppLink], at time: TimeInterval) -> [MusicAppLink] {
        receive(.links(musicApps.filter(\.real).map { LiveLink(id: $0.id, url: $0.url.absoluteString) }), at: time)
    }

    /// Returns the real links that replaced a search link.
    @discardableResult
    public mutating func receive(_ message: LiveMessage, at time: TimeInterval) -> [MusicAppLink] {
        guard listening(at: time) else { return [] }
        switch message {
        case .done:
            doneAt = time
            return []
        case .links(let links):
            return links.compactMap { replaceSearchLink(with: $0) }
        }
    }

    /// A music app showing a real link, or with no row on the page, keeps what it shows.
    private mutating func replaceSearchLink(with link: LiveLink) -> MusicAppLink? {
        guard link.url.hasPrefix("https://"), let url = URL(string: link.url),
            let index = bop.musicApps.firstIndex(where: { $0.id == link.id }), !bop.musicApps[index].real
        else { return nil }
        let real = MusicAppLink(id: link.id, name: bop.musicApps[index].name, url: url, real: true)
        bop.musicApps[index] = real
        return real
    }
}

/// A Bop page's bop, filling in with Live links while a look runs: from `listen` until the look's done or
/// `LiveLinks.listenFor` has passed. A socket that can't open or drops changes nothing; the links are stored, and the
/// next read shows them. Coming back to boppin in that time reads the bop once for the links found meanwhile and opens
/// the socket again (#181): iOS may close it in the background, as boppin.de's bop page found in Safari.
@MainActor @Observable
public final class LiveBop {
    public typealias Socket = @Sendable (URLRequest) -> Connection
    /// Each real link as it replaces a search link, and when the person could see it, for a Claimed link's Auto-open.
    public typealias Found = @MainActor (MusicAppLink, TimeInterval) -> Void

    /// An open socket: its messages as they come, and a way to close it, which ends them.
    public struct Connection: Sendable {
        public let messages: AsyncThrowingStream<Data, any Error>
        public let close: @Sendable () -> Void

        public init(messages: AsyncThrowingStream<Data, any Error>, close: @escaping @Sendable () -> Void) {
            self.messages = messages
            self.close = close
        }
    }

    /// The page's time: seconds since it started loading, and a wait until a time since then.
    public struct Clock: Sendable {
        let elapsed: @Sendable () -> TimeInterval
        let wait: @Sendable (TimeInterval) async -> Void

        public init(
            elapsed: @escaping @Sendable () -> TimeInterval, wait: @escaping @Sendable (TimeInterval) async -> Void
        ) {
            self.elapsed = elapsed
            self.wait = wait
        }

        public static func startingNow() -> Clock {
            let start = ContinuousClock.now
            return Clock(
                elapsed: {
                    let since = start.duration(to: .now).components
                    return TimeInterval(since.seconds) + TimeInterval(since.attoseconds) / 1e18
                },
                wait: { time in try? await ContinuousClock().sleep(until: start.advanced(by: .seconds(time))) }
            )
        }
    }

    public var bop: Bop { links.bop }
    public private(set) var listening: Bool

    private var links: LiveLinks
    private var started = false
    private let looking: Bool
    private var away = false
    /// Found while the person was away: `found` is told of them on coming back (`../libs/bop/cases/auto-open.json`).
    private var foundAway: [MusicAppLink] = []
    private var connection: Connection?
    private let comingsBack = AsyncStream<Void>.makeStream(bufferingPolicy: .bufferingNewest(1))
    private let api: BoppinAPI
    private let request: URLRequest
    private let socket: Socket
    private let clock: Clock
    private let found: Found

    public init(
        _ bop: Bop,
        looking: Bool,
        api: BoppinAPI,
        socket: @escaping Socket = { LiveBop.webSocket($0) },
        clock: Clock = .startingNow(),
        found: @escaping Found = { _, _ in }
    ) {
        links = LiveLinks(bop)
        listening = looking
        self.looking = looking
        self.api = api
        request = api.liveLinksRequest(for: bop.id)
        self.socket = socket
        self.clock = clock
        self.found = found
    }

    /// Returns when listening stops, or when the task it runs in is cancelled. A page listens once.
    public func listen() async {
        guard listening, !started else { return }
        started = true
        let clock = self.clock
        await withTaskGroup(of: Void.self) { group in
            group.addTask { await clock.wait(LiveLinks.listenFor) }
            group.addTask { await self.takeLiveLinks() }
            // Whichever ends first: the time for Live links, or the look.
            _ = await group.next()
            group.cancelAll()
        }
        listening = false
    }

    /// Returns once the look is done. A socket that dropped is opened again when the person comes back to boppin.
    private func takeLiveLinks() async {
        guard await !takeMessages() else { return }
        for await _ in comingsBack.stream {
            guard await !takeMessages() else { return }
        }
    }

    /// Opens a socket and takes its messages until it closes. Returns whether the page stopped listening.
    private func takeMessages() async -> Bool {
        let opened = socket(request)
        connection = opened
        // A stream whose reader stops early isn't ended, so the socket is closed outright.
        defer { opened.close() }
        do {
            for try await text in opened.messages {
                guard let message = LiveMessage(json: text) else { continue }
                guard stillListening(after: message) else { return true }
            }
        } catch {}
        return false
    }

    /// The person left boppin.
    public func wentAway() {
        away = true
    }

    /// The person came back to boppin: a page still listening reads its bop once for the links found meanwhile, takes
    /// them as Live links, and listens on a new socket. One that closed in the background may not have said so yet.
    public func cameBack() async {
        guard away else { return }
        away = false
        let backAt = clock.elapsed()
        for link in foundAway { found(link, backAt) }
        foundAway = []
        guard looking, links.asks(onComingBackAt: backAt) else { return }
        if let connection {
            comingsBack.continuation.yield()
            connection.close()
        }
        guard case .success(let read) = await api.readBop(bop.id) else { return }
        let takenAt = clock.elapsed()
        for link in links.caughtUp(with: read.bop.musicApps, at: takenAt) {
            tell(link, foundAt: takenAt)
        }
    }

    /// Tells `found` of a real link, or keeps it for coming back while the person is away.
    func tell(_ link: MusicAppLink, foundAt time: TimeInterval) {
        if away {
            foundAway.append(link)
        } else {
            found(link, time)
        }
    }

    private func stillListening(after message: LiveMessage) -> Bool {
        let now = clock.elapsed()
        for link in links.receive(message, at: now) {
            tell(link, foundAt: now)
        }
        return links.listening(at: now)
    }

    // Public for the init's default argument, which a caller outside the package evaluates.
    public nonisolated static func webSocket(_ request: URLRequest) -> Connection {
        let task = URLSession.shared.webSocketTask(with: request)
        let (messages, continuation) = AsyncThrowingStream<Data, any Error>.makeStream()
        let reader = Task {
            do {
                while true {
                    switch try await task.receive() {
                    case .string(let text): continuation.yield(Data(text.utf8))
                    case .data(let data): continuation.yield(data)
                    @unknown default: continue
                    }
                }
            } catch {
                continuation.finish(throwing: error)
            }
        }
        continuation.onTermination = { _ in
            reader.cancel()
            task.cancel(with: .goingAway, reason: nil)
        }
        task.resume()
        // Ends the messages itself: a socket iOS killed in the background may not answer its cancelling at once.
        return Connection(messages: messages, close: { continuation.finish() })
    }
}

extension BoppinAPI {
    /// The bop's Live links socket: `ws` against the stand-in's `http`, else `wss`.
    func liveLinksRequest(for id: String) -> URLRequest {
        let address = base.appending(path: "api/v1/bops").appending(path: id).appending(path: "live")
        var components = URLComponents(url: address, resolvingAgainstBaseURL: false)
        components?.scheme = base.scheme == "http" ? "ws" : "wss"
        var request = URLRequest(url: components?.url ?? address)
        request.setValue(Boppin.userAgent, forHTTPHeaderField: "User-Agent")
        return request
    }
}
