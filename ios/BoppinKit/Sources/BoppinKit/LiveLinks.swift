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
    /// A paste's request lives up to 30 s after its answer, and the look's lock a little longer (`LOOK_LOCK_MS` in
    /// `../libs/bop/src/live-links.ts`).
    public static let listenFor: TimeInterval = 35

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

    public mutating func receive(_ message: LiveMessage, at time: TimeInterval) {
        guard listening(at: time) else { return }
        switch message {
        case .done: doneAt = time
        case .links(let links): links.forEach { replaceSearchLink(with: $0) }
        }
    }

    /// A music app showing a real link, or with no row on the page, keeps what it shows.
    private mutating func replaceSearchLink(with link: LiveLink) {
        guard link.url.hasPrefix("https://"), let url = URL(string: link.url),
              let index = bop.musicApps.firstIndex(where: { $0.id == link.id }), !bop.musicApps[index].real
        else { return }
        var musicApps = bop.musicApps
        musicApps[index] = MusicAppLink(id: link.id, name: musicApps[index].name, url: url, real: true)
        bop = Bop(id: bop.id, shortLink: bop.shortLink, title: bop.title, artist: bop.artist, album: bop.album, cover: bop.cover,
                  shown: bop.shown, musicApps: musicApps)
    }
}

/// A Bop page's bop, filling in with Live links while a look runs: from `listen` until the look's done or 35 s.
/// A socket that can't open or drops changes nothing; the links are stored, and the next read shows them.
@MainActor @Observable
public final class LiveBop {
    public typealias Socket = @Sendable (URLRequest) -> AsyncThrowingStream<Data, any Error>

    /// The page's time: seconds since it started loading, and a wait until a time since then.
    public struct Clock: Sendable {
        let elapsed: @Sendable () -> TimeInterval
        let wait: @Sendable (TimeInterval) async -> Void

        public init(elapsed: @escaping @Sendable () -> TimeInterval, wait: @escaping @Sendable (TimeInterval) async -> Void) {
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

    public var bop: Bop { live.bop }
    /// True from the start while a look runs, until listening stops.
    public private(set) var listening: Bool

    private var live: LiveLinks
    private var started = false
    private let request: URLRequest
    private let socket: Socket
    private let clock: Clock

    /// `looking` is the bop answer's: true while a look for the bop runs.
    public init(
        _ bop: Bop,
        looking: Bool,
        base: URL,
        socket: @escaping Socket = { LiveBop.webSocket($0) },
        clock: Clock = .startingNow()
    ) {
        live = LiveLinks(bop)
        listening = looking
        request = Self.liveRequest(for: bop.id, base: base)
        self.socket = socket
        self.clock = clock
    }

    /// Returns when listening stops, or when the task it runs in is cancelled. A page listens once.
    public func listen() async {
        guard listening, !started else { return }
        started = true
        let messages = socket(request)
        let clock = self.clock
        await withTaskGroup(of: Void.self) { group in
            group.addTask { await clock.wait(LiveLinks.listenFor) }
            group.addTask {
                do {
                    for try await text in messages {
                        guard let message = LiveMessage(json: text) else { continue }
                        guard await self.receive(message) else { return }
                    }
                } catch {}
            }
            // Whichever ends first, the 35 s or the socket; ending the socket's stream closes it.
            _ = await group.next()
            group.cancelAll()
        }
        listening = false
    }

    /// Whether the page still listens.
    private func receive(_ message: LiveMessage) -> Bool {
        let now = clock.elapsed()
        live.receive(message, at: now)
        return live.listening(at: now)
    }

    static func liveRequest(for id: String, base: URL) -> URLRequest {
        let address = base.appending(path: "api/v1/bops").appending(path: id).appending(path: "live")
        var components = URLComponents(url: address, resolvingAgainstBaseURL: false)
        components?.scheme = base.scheme == "http" ? "ws" : "wss"
        var request = URLRequest(url: components?.url ?? address)
        request.setValue(Boppin.userAgent, forHTTPHeaderField: "User-Agent")
        return request
    }

    /// The socket's text messages, as they come, until it closes or the stream ends.
    nonisolated static func webSocket(_ request: URLRequest) -> AsyncThrowingStream<Data, any Error> {
        AsyncThrowingStream { continuation in
            let task = URLSession.shared.webSocketTask(with: request)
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
        }
    }
}
