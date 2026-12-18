import BoppinKit
import Foundation
import Synchronization

// What a Claimed link's Bop page runs on in a test: its time, its Live links' socket and its bop's read.

/// The test's own time. Each clock counts from when it was started, as `LiveBop.Clock.startingNow()` does.
final class PageTime: Sendable {
    private let now = Mutex(0.0)
    private let moments = Moments()

    var seconds: Double { now.withLock { $0 } }
    /// A page waits for its time to listen to end.
    var waitedFor: Bool { !moments.waiting.isEmpty }

    func pass(to seconds: Double) {
        now.withLock { $0 = seconds }
        moments.pass(to: .seconds(seconds))
    }

    func clock() -> LiveBop.Clock {
        let start = seconds
        return LiveBop.Clock(
            elapsed: { self.seconds - start },
            wait: { time in try? await self.moments.sleep(.seconds(start + time - self.seconds)) }
        )
    }
}

/// The Worker's end of a page's Live links: each socket the page opens stays open, also while the person is away, until
/// the test or the page closes it. The newest one takes what the test sends.
final class OpenSocket: Sendable {
    private let sockets = Mutex<[AsyncThrowingStream<Data, any Error>.Continuation]>([])

    /// How many the page has opened.
    var opened: Int { sockets.withLock { $0.count } }

    var open: LiveBop.Socket {
        { _ in
            let (messages, sender) = AsyncThrowingStream<Data, any Error>.makeStream()
            self.sockets.withLock { $0.append(sender) }
            return LiveBop.Connection(messages: messages, close: { sender.finish() })
        }
    }

    func close() {
        sockets.withLock { $0.last }?.finish()
    }

    func send(_ message: [String: Any]) throws {
        let data = try JSONSerialization.data(withJSONObject: message)
        sockets.withLock { $0.last }?.yield(data)
    }
}

/// The Worker's answer to a bop's read while its look runs: `musicApp` shows what a rule case says, its real link at
/// `url`, beside Spotify's real link.
func bopRead(where musicApp: String, shows: String, url: String = "https://example.com/track/1") throws -> Data {
    var musicApps: [[String: Any]] = [
        [
            "id": "spotify", "name": "Spotify", "url": "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
            "real": true,
        ]
    ]
    switch shows {
    case "search link":
        musicApps.append(["id": musicApp, "name": musicApp, "url": "https://example.com/search?q=rick", "real": false])
    case "real link": musicApps.append(["id": musicApp, "name": musicApp, "url": url, "real": true])
    default: break
    }
    let bop: [String: Any] = [
        "id": "Ab3dE9xZ", "shortLink": "https://boppin.de/s/Ab3dE9xZ", "title": "Never Gonna Give You Up",
        "artist": "Rick Astley",
        "shown": 5, "musicApps": musicApps,
    ]
    return try JSONSerialization.data(withJSONObject: ["bop": bop, "looking": true] as [String: Any])
}
