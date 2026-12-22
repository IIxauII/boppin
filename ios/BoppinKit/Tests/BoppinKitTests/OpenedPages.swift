import BoppinKit
import Foundation
import Synchronization

final class PageTime: Sendable {
    private let now = Mutex(0.0)
    private let moments = Moments()

    var seconds: Double { now.withLock { $0 } }
    var waiting: [Duration] { moments.waiting }
    var waitedFor: Bool { !waiting.isEmpty }

    func pass(to seconds: Double) {
        now.withLock { $0 = seconds }
        moments.pass(to: .seconds(seconds))
    }

    func sleep(_ duration: Duration) async throws {
        try await moments.sleep(duration)
    }

    func clock() -> LiveBop.Clock {
        let start = seconds
        return LiveBop.Clock(
            elapsed: { self.seconds - start },
            wait: { time in try? await self.moments.sleep(.seconds(start + time - self.seconds)) }
        )
    }
}

final class OpenSocket: Sendable {
    private let sockets = Mutex<[AsyncThrowingStream<Data, any Error>.Continuation]>([])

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

func bopRead(
    where musicApp: String, shows: String, url: String = "https://example.com/track/1", looking: Bool = true
) throws -> Data {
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
    return try bopRead(musicApps: musicApps, looking: looking)
}

func bopRead(musicApps: [[String: Any]], looking: Bool = true) throws -> Data {
    let bop: [String: Any] = [
        "id": "Ab3dE9xZ", "shortLink": "https://boppin.de/s/Ab3dE9xZ", "title": "Never Gonna Give You Up",
        "artist": "Rick Astley",
        "shown": 5, "musicApps": musicApps,
    ]
    return try JSONSerialization.data(withJSONObject: ["bop": bop, "looking": looking] as [String: Any])
}
