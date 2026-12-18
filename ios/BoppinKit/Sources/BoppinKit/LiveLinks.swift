import Foundation
import Observation

public struct LiveLink: Decodable, Equatable, Hashable, Sendable {
    public let id: String
    public let url: String

    public init(id: String, url: String) {
        self.id = id
        self.url = url
    }
}

public enum LiveMessage: Equatable, Sendable {
    case links([LiveLink])
    case done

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

    // A newer Worker may write a link differently: that costs the link alone, not the message.
    private struct LinkOrNot: Decodable {
        let link: LiveLink?

        init(from decoder: any Decoder) throws {
            link = try? LiveLink(from: decoder)
        }
    }
}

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

    public func asks(onComingBackAt time: TimeInterval) -> Bool {
        listening(at: time)
    }

    @discardableResult
    public mutating func caughtUp(with musicApps: [MusicAppLink], at time: TimeInterval) -> [MusicAppLink] {
        receive(.links(musicApps.filter(\.real).map { LiveLink(id: $0.id, url: $0.url.absoluteString) }), at: time)
    }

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

    private mutating func replaceSearchLink(with link: LiveLink) -> MusicAppLink? {
        guard link.url.hasPrefix("https://"), let url = URL(string: link.url),
            let index = bop.musicApps.firstIndex(where: { $0.id == link.id }), !bop.musicApps[index].real
        else { return nil }
        let real = MusicAppLink(id: link.id, name: bop.musicApps[index].name, url: url, real: true)
        bop.musicApps[index] = real
        return real
    }
}

@MainActor @Observable
public final class LiveBop {
    public typealias Socket = @Sendable (URLRequest) -> Connection
    public typealias Found = @MainActor (MusicAppLink, TimeInterval) -> Void

    public struct Connection: Sendable {
        public let messages: AsyncThrowingStream<Data, any Error>
        public let close: @Sendable () -> Void

        public init(messages: AsyncThrowingStream<Data, any Error>, close: @escaping @Sendable () -> Void) {
            self.messages = messages
            self.close = close
        }
    }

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

    public func listen() async {
        guard listening, !started else { return }
        started = true
        let clock = self.clock
        await withTaskGroup(of: Void.self) { group in
            group.addTask { await clock.wait(LiveLinks.listenFor) }
            group.addTask { await self.takeLiveLinks() }
            _ = await group.next()
            group.cancelAll()
        }
        listening = false
    }

    private func takeLiveLinks() async {
        guard await !takeMessages() else { return }
        for await _ in comingsBack.stream {
            guard await !takeMessages() else { return }
        }
    }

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

    public func wentAway() {
        away = true
    }

    public func cameBack() async {
        guard away else { return }
        away = false
        let backAt = clock.elapsed()
        for link in foundAway { found(link, backAt) }
        foundAway = []
        guard looking, links.asks(onComingBackAt: backAt) else { return }
        // Opened again either way: a socket iOS closed in the background may not have said so yet.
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

    // Public only for the init's default argument, which a caller outside the package evaluates.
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
    func liveLinksRequest(for id: String) -> URLRequest {
        let address = base.appending(path: "api/v1/bops").appending(path: id).appending(path: "live")
        var components = URLComponents(url: address, resolvingAgainstBaseURL: false)
        components?.scheme = base.scheme == "http" ? "ws" : "wss"
        var request = URLRequest(url: components?.url ?? address)
        request.setValue(Boppin.userAgent, forHTTPHeaderField: "User-Agent")
        return request
    }
}
