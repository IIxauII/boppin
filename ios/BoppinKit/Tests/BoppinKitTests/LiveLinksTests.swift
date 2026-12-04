import BoppinKit
import Foundation
import Synchronization
import Testing

private struct LiveLinksRuleCases: Decodable {
    struct Case: Decodable {
        let musicApp: String
        let shows: String
        let url: String
        let sentAtS: Double?
        let doneAtS: Double?
        let then: String
        let stopsListeningAtS: Double
    }

    let cases: [Case]
}

/// A bop whose `musicApp` shows what the rule case says, beside Spotify's real link.
private func bop(where musicApp: String, shows: String) throws -> Bop {
    var musicApps: [[String: Any]] = [["id": "spotify", "name": "Spotify", "url": "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC", "real": true]]
    switch shows {
    case "search link": musicApps.append(["id": musicApp, "name": musicApp, "url": "https://example.com/search?q=rick", "real": false])
    case "real link": musicApps.append(["id": musicApp, "name": musicApp, "url": "https://example.com/track/1", "real": true])
    default: break
    }
    let bop: [String: Any] = [
        "id": "Ab3dE9xZ", "shortLink": "https://boppin.de/s/Ab3dE9xZ", "title": "Never Gonna Give You Up", "artist": "Rick Astley",
        "shown": 5, "musicApps": musicApps,
    ]
    return try JSONDecoder().decode(Bop.self, from: JSONSerialization.data(withJSONObject: bop))
}

private func message(_ json: [String: Any]) throws -> LiveMessage {
    try #require(LiveMessage(json: JSONSerialization.data(withJSONObject: json)))
}

@Test func liveLinksFillTheBopPageAsTheRuleCasesSay() throws {
    let file = Answers.libs.appending(path: "bop/cases/live-links.json")
    let cases = try JSONDecoder().decode(LiveLinksRuleCases.self, from: Data(contentsOf: file)).cases
    #expect(cases.count >= 10)
    for rule in cases {
        let before = try bop(where: rule.musicApp, shows: rule.shows)
        var events: [(at: Double, message: LiveMessage)] = []
        if let sent = rule.sentAtS {
            events.append((sent, try message(["type": "link", "links": [["id": rule.musicApp, "url": rule.url]]])))
        }
        if let done = rule.doneAtS { events.append((done, .done)) }
        var live = LiveLinks(before)
        for event in events.sorted(by: { $0.at < $1.at }) {
            live.receive(event.message, at: event.at)
        }
        let name = "\(rule.shows), sent at \(String(describing: rule.sentAtS)), done at \(String(describing: rule.doneAtS))"
        #expect(live.stopsListeningAt == rule.stopsListeningAtS, "\(name)")
        let shown = live.bop.musicApps.first { $0.id == rule.musicApp }
        switch rule.then {
        case "real link":
            #expect(shown == MusicAppLink(id: rule.musicApp, name: rule.musicApp, url: URL(string: rule.url)!, real: true), "\(name)")
        default:
            #expect(live.bop == before, "\(name)")
        }
    }
}

@Test func everySavedLiveMessageIsRead() throws {
    let folder = "bop/answers/saved/v1/bops/live"
    let messages = try Answers.files(in: folder).filter { !$0.hasSuffix("no-such-bop.json") }.map(Answers.liveMessage)
    #expect(messages.count == 3)
    #expect(try Answers.liveMessage("\(folder)/done.json") == .done)
    #expect(try Answers.liveMessage("\(folder)/link.json") == .links([
        LiveLink(id: "youtube", url: "https://music.youtube.com/watch?v=Om61naQC8is"),
        LiveLink(id: "tidal", url: "https://tidal.com/track/490851477"),
    ]))
    guard case .links(let snapshot) = try Answers.liveMessage("\(folder)/snapshot.json") else {
        Issue.record("the snapshot holds no links")
        return
    }
    #expect(snapshot.map(\.id) == ["apple", "deezer", "spotify"])
}

/// A socket to a bop that doesn't exist fails to open, which changes nothing (`aSocketThatFailsChangesNothing`).
@Test func theSavedRefusalForNoSuchBopIsNoSuchBop() throws {
    let (status, body) = try Answers.answer("bop/answers/saved/v1/bops/live/no-such-bop.json")
    #expect(status == 404)
    let refusal = try JSONDecoder().decode([String: Refusal].self, from: body)["refusal"]
    #expect(refusal?.code == "noSuchBop")
    #expect(refusal?.canRetry == false)
}

@Test(arguments: [
    #"{"type":"aTypeNoBoppinAppKnows","links":[]}"#,
    #"{"links":[{"id":"tidal","url":"https://tidal.com/track/1"}]}"#,
    "not JSON",
])
func aMessageNoBoppinAppKnowsIsPassedBy(text: String) {
    #expect(LiveMessage(json: Data(text.utf8)) == nil)
}

@Test func aLinkThatIsntReadableIsDroppedAndTheRestKept() throws {
    let text = #"{"type":"link","links":[{"id":7,"url":"https://tidal.com/track/1"},{"id":"tidal","url":"https://tidal.com/track/2"},{"id":"youtube"}]}"#
    #expect(LiveMessage(json: Data(text.utf8)) == .links([LiveLink(id: "tidal", url: "https://tidal.com/track/2")]))
}

/// A socket that sends `messages` and then closes, or holds open, recording what asked for it and whether it closed.
private final class FakeSocket: Sendable {
    private let state = Mutex(State())
    let messages: [Data]
    let holdsOpen: Bool
    let fails: Bool

    struct State {
        var requests: [URLRequest] = []
        var closed = false
    }

    init(_ messages: [Data] = [], holdsOpen: Bool = false, fails: Bool = false) {
        self.messages = messages
        self.holdsOpen = holdsOpen
        self.fails = fails
    }

    var requests: [URLRequest] { state.withLock { $0.requests } }
    var closed: Bool { state.withLock { $0.closed } }

    var open: LiveBop.Socket {
        { request in
            self.state.withLock { $0.requests.append(request) }
            let messages = AsyncThrowingStream<Data, any Error> { continuation in
                for message in self.messages { continuation.yield(message) }
                if self.fails {
                    continuation.finish(throwing: URLError(.badServerResponse))
                } else if !self.holdsOpen {
                    continuation.finish()
                }
            }
            return LiveBop.Connection(messages: messages, close: { self.state.withLock { $0.closed = true } })
        }
    }
}

/// A clock where every message arrives `at` seconds after loading, and the 35 s come at once when `timesOut`, else never.
private func fakeClock(at seconds: Double = 1, timesOut: Bool = false) -> LiveBop.Clock {
    LiveBop.Clock(
        elapsed: { seconds },
        wait: { _ in
            if timesOut { return }
            try? await Task.sleep(for: .seconds(3600))
        }
    )
}

private func saved(_ name: String) throws -> Data {
    try Answers.liveMessageText("bop/answers/saved/v1/bops/live/\(name).json")
}

/// The Maker's Bop page for a new song, its look running, on `socket`.
@MainActor private func newSongPage(on socket: FakeSocket, clock: LiveBop.Clock = fakeClock()) async throws -> (page: LiveBop, before: Bop) {
    let before = try await Answers.bop("bop/answers/saved/v1/bops/new-song.json")
    return (LiveBop(before, looking: true, api: BoppinAPI(base: BuildSettings.boppinDe), socket: socket.open, clock: clock), before)
}

@MainActor @Test func eachRealLinkReplacesItsSearchLinkAsItIsFoundUntilDone() async throws {
    let socket = FakeSocket([try saved("snapshot"), try saved("link"), try saved("done")])
    let (page, before) = try await newSongPage(on: socket)
    await page.listen()

    let real = Dictionary(uniqueKeysWithValues: page.bop.musicApps.filter(\.real).map { ($0.id, $0.url.absoluteString) })
    #expect(real == [
        "spotify": "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
        "youtube": "https://music.youtube.com/watch?v=Om61naQC8is",
        "apple": "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421",
        "deezer": "https://www.deezer.com/track/14408104",
        "tidal": "https://tidal.com/track/490851477",
    ])
    #expect(page.bop.musicApps.map(\.id) == before.musicApps.map(\.id))
    #expect(page.bop.musicApps.map(\.name) == before.musicApps.map(\.name))
    #expect(!page.listening)
    #expect(socket.closed)
}

@MainActor @Test func theBoppinAppListensOnlyWhileALookRuns() async throws {
    let before = try await Answers.bop("bop/answers/saved/v1/bops/known-song.json")
    let socket = FakeSocket([try saved("link")])
    let page = LiveBop(before, looking: false, api: BoppinAPI(base: BuildSettings.boppinDe), socket: socket.open, clock: fakeClock())
    #expect(!page.listening)
    await page.listen()
    #expect(socket.requests.isEmpty)
    #expect(page.bop == before)
}

@MainActor @Test func listeningAsksForTheBopsLiveLinksFromTheBoppinApp() async throws {
    let before = try await Answers.bop("bop/answers/saved/v1/bops/new-song.json")
    for (base, live) in [
        ("https://boppin.de", "wss://boppin.de/api/v1/bops/Ab3dE9xZ/live"),
        ("http://127.0.0.1:8787", "ws://127.0.0.1:8787/api/v1/bops/Ab3dE9xZ/live"),
    ] {
        let socket = FakeSocket()
        await LiveBop(before, looking: true, api: BoppinAPI(base: URL(string: base)!), socket: socket.open, clock: fakeClock()).listen()
        let request = try #require(socket.requests.first)
        #expect(socket.requests.count == 1)
        #expect(request.url == URL(string: live)!)
        #expect(request.value(forHTTPHeaderField: "User-Agent") == "boppin-ios")
    }
}

@MainActor @Test(.timeLimit(.minutes(1))) func listeningStopsAfter35sThoughTheSocketStaysOpen() async throws {
    let socket = FakeSocket([try saved("link")], holdsOpen: true)
    let (page, _) = try await newSongPage(on: socket, clock: fakeClock(timesOut: true))
    await page.listen()
    #expect(!page.listening)
    #expect(socket.closed)
}

@MainActor @Test(.timeLimit(.minutes(1))) func listeningStopsAtDoneThoughTheSocketStaysOpen() async throws {
    let socket = FakeSocket([try saved("done"), try saved("link")], holdsOpen: true)
    let (page, before) = try await newSongPage(on: socket)
    await page.listen()
    #expect(!page.listening)
    #expect(socket.closed)
    #expect(page.bop == before)
}

@MainActor @Test func aLinkSentPast35sChangesNothing() async throws {
    let (page, before) = try await newSongPage(on: FakeSocket([try saved("link")]), clock: fakeClock(at: 35))
    await page.listen()
    #expect(page.bop == before)
}

@MainActor @Test func aSocketThatFailsChangesNothing() async throws {
    let (page, before) = try await newSongPage(on: FakeSocket(fails: true))
    await page.listen()
    #expect(page.bop == before)
    #expect(!page.listening)
}

@MainActor @Test func aPageListensOnce() async throws {
    let socket = FakeSocket([try saved("done")])
    let (page, _) = try await newSongPage(on: socket)
    await page.listen()
    await page.listen()
    #expect(socket.requests.count == 1)
}
