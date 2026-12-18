import BoppinKit
import Foundation
import Synchronization
import Testing

private struct LiveLinksCase: Decodable {
    let musicApp: String
    let shows: String
    let type: String
    let url: String
    let sentAtS: Double?
    let doneAtS: Double?
    let shownAtS: Double
    let away: Away?
    let asksAtS: Double?
    let answeredAtS: Double?
    let then: String
    let stopsListeningAtS: Double

    struct Away: Decodable {
        let leftAtS: Double
        let backAtS: Double
        let socket: Socket
    }

    enum Socket: String, Decodable {
        case closes
        case staysOpen = "stays open"
    }
}

/// What comes in a rule case, in the order taken where two come at once.
private enum Comes: Int {
    case stillListening, link, leaving, comingBack, done, stopped
}

/// A Claimed link's Bop page, run on the test's time: its bop is asked for at 0 s and read at `shownAtS`.
@MainActor @Test(.timeLimit(.minutes(1))) func liveLinksFillTheBopPageAsTheRuleCasesSay() async throws {
    let cases: [LiveLinksCase] = try Answers.ruleCases("bop/cases/live-links.json")
    #expect(cases.count >= 31)
    for rule in cases {
        let name =
            "\(rule.type) \(rule.shows), sent at \(String(describing: rule.sentAtS)), done at \(String(describing: rule.doneAtS)), shown at \(rule.shownAtS), away \(String(describing: rule.away))"
        let time = PageTime()
        let socket = OpenSocket()
        let readsAt = Mutex<[Double]>([])
        let asStored = try bopRead(where: rule.musicApp, shows: rule.shows)
        let withTheLink = try bopRead(where: rule.musicApp, shows: "real link", url: rule.url)
        let api = BoppinAPI(base: BuildSettings.boppinDe) { request in
            let first = readsAt.withLock { reads in
                reads.append(time.seconds)
                return reads.count == 1
            }
            if let answeredAt = first ? rule.shownAtS : rule.answeredAtS { time.pass(to: answeredAt) }
            let found = rule.sentAtS.map { $0 <= time.seconds } ?? false
            return (
                !first && found ? withTheLink : asStored,
                HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            )
        }
        let opening = ClaimedLinkOpening(
            ClaimedLink(URL(string: "https://boppin.de/s/Ab3dE9xZ")!)!,
            savedMusicApp: nil,
            api: api,
            socket: socket.open,
            clock: { time.clock() },
            openMusicApp: { _ in }
        )
        await PasteBox(makeBop: { _ in .refused(.noConnection) }).open(opening)
        let page = try #require(opening.state.bopPage, "\(name)")
        let before = page.bop
        let listening = Task { await page.listen() }
        defer { listening.cancel() }
        #expect(await eventually { time.waitedFor && socket.opened == 1 }, "\(name): never listened")

        var coming: [(atS: Double, comes: Comes)] = [
            (rule.stopsListeningAtS - 0.1, .stillListening), (rule.stopsListeningAtS, .stopped),
        ]
        let missed =
            rule.away.flatMap { away in rule.sentAtS.map { away.socket == .closes && away.leftAtS..<away.backAtS ~= $0 }
            } ?? false
        if let sent = rule.sentAtS, !missed { coming.append((sent, .link)) }
        if let done = rule.doneAtS { coming.append((done, .done)) }
        if let away = rule.away {
            coming.append((away.leftAtS, .leaving))
            coming.append((away.backAtS, .comingBack))
        }
        let real = MusicAppLink(id: rule.musicApp, name: rule.musicApp, url: URL(string: rule.url)!, real: true)

        for next in coming.sorted(by: { ($0.atS, $0.comes.rawValue) < ($1.atS, $1.comes.rawValue) }) {
            time.pass(to: next.atS)
            switch next.comes {
            case .stillListening:
                #expect(page.listening, "\(name): listens no more at \(next.atS) s")
            case .link:
                try socket.send(["type": rule.type, "links": [["id": rule.musicApp, "url": rule.url]]])
                if rule.then == "real link" {
                    #expect(await eventually { page.bop.musicApps.contains(real) }, "\(name): not taken")
                } else {
                    // Given the time to show, were it taken.
                    try await Task.sleep(for: .milliseconds(20))
                }
            case .leaving:
                page.wentAway()
                if rule.away?.socket == .closes { socket.close() }
            case .comingBack:
                await page.cameBack()
                if rule.asksAtS != nil, time.seconds < rule.stopsListeningAtS {
                    #expect(await eventually { socket.opened == 2 }, "\(name): opened no socket again")
                }
            case .done:
                try socket.send(["type": "done"])
            case .stopped:
                #expect(await eventually { !page.listening }, "\(name): still listening at \(next.atS) s")
            }
        }

        let asksAt = readsAt.withLock { Array($0.dropFirst()) }
        #expect(asksAt == (rule.asksAtS.map { [$0] } ?? []), "\(name)")
        if rule.asksAtS == nil { #expect(socket.opened == 1, "\(name): opened a socket again") }
        if rule.then == "real link" {
            #expect(page.bop.musicApps.contains(real), "\(name)")
        } else {
            #expect(page.bop == before, "\(name)")
        }
    }
}

/// The Maker's Bop page, its link pasted a while after the Paste box was made and its bop slow to come.
@MainActor @Test(.timeLimit(.minutes(1))) func aPastedBopsLiveLinksCountFromThePaste() async throws {
    let made = try await Answers.bop("bop/answers/saved/v1/bops/new-song.json")
    let time = PageTime()
    let box = PasteBox(
        makeBop: { _ in
            time.pass(to: 6)
            return .made(made, looking: true)
        },
        clock: { time.clock() }
    )
    time.pass(to: 1)
    await box.pick("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")
    let page = LiveBop(
        try #require(box.state.made), looking: true, api: BoppinAPI(base: BuildSettings.boppinDe),
        socket: OpenSocket().open, clock: box.askedAt)
    let listening = Task { await page.listen() }
    defer { listening.cancel() }
    #expect(await eventually { time.waitedFor })
    time.pass(to: 1 + Look.Rules.liveLinksFor - 0.1)
    // Given the time to stop, were its time over.
    try await Task.sleep(for: .milliseconds(20))
    #expect(page.listening)
    time.pass(to: 1 + Look.Rules.liveLinksFor)
    #expect(await eventually { !page.listening })
}

@Test func everySavedLiveMessageIsRead() throws {
    let folder = "bop/answers/saved/v1/bops/live"
    let messages = try Answers.files(in: folder).filter { !$0.hasSuffix("no-such-bop.json") }.map(Answers.liveMessage)
    #expect(messages.count == 3)
    #expect(try Answers.liveMessage("\(folder)/done.json") == .done)
    #expect(
        try Answers.liveMessage("\(folder)/link.json")
            == .links([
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
    let text =
        #"{"type":"link","links":[{"id":7,"url":"https://tidal.com/track/1"},{"id":"tidal","url":"https://tidal.com/track/2"},{"id":"youtube"}]}"#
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
            let (messages, sender) = AsyncThrowingStream<Data, any Error>.makeStream()
            for message in self.messages { sender.yield(message) }
            if self.fails {
                sender.finish(throwing: URLError(.badServerResponse))
            } else if !self.holdsOpen {
                sender.finish()
            }
            return LiveBop.Connection(
                messages: messages,
                close: {
                    self.state.withLock { $0.closed = true }
                    sender.finish()
                })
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
@MainActor private func newSongPage(on socket: FakeSocket, clock: LiveBop.Clock = fakeClock()) async throws -> (
    page: LiveBop, before: Bop
) {
    let before = try await Answers.bop("bop/answers/saved/v1/bops/new-song.json")
    return (
        LiveBop(before, looking: true, api: BoppinAPI(base: BuildSettings.boppinDe), socket: socket.open, clock: clock),
        before
    )
}

@MainActor @Test func eachRealLinkReplacesItsSearchLinkAsItIsFoundUntilDone() async throws {
    let socket = FakeSocket([try saved("snapshot"), try saved("link"), try saved("done")])
    let (page, before) = try await newSongPage(on: socket)
    await page.listen()

    let real = Dictionary(
        uniqueKeysWithValues: page.bop.musicApps.filter(\.real).map { ($0.id, $0.url.absoluteString) })
    #expect(
        real == [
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
    let page = LiveBop(
        before, looking: false, api: BoppinAPI(base: BuildSettings.boppinDe), socket: socket.open, clock: fakeClock())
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
        let socket = FakeSocket([try saved("done")])
        await LiveBop(
            before, looking: true, api: BoppinAPI(base: URL(string: base)!), socket: socket.open, clock: fakeClock()
        ).listen()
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

@MainActor @Test(.timeLimit(.minutes(1))) func aSocketThatFailsChangesNothing() async throws {
    let socket = FakeSocket(fails: true)
    let (page, before) = try await newSongPage(on: socket)
    let listening = Task { await page.listen() }
    defer { listening.cancel() }
    #expect(await eventually { socket.closed })
    #expect(page.bop == before)
    #expect(socket.requests.count == 1)
}

@MainActor @Test func aPageListensOnce() async throws {
    let socket = FakeSocket([try saved("done")])
    let (page, _) = try await newSongPage(on: socket)
    await page.listen()
    await page.listen()
    #expect(socket.requests.count == 1)
}

/// How many times the bop was read.
private final class Reads: Sendable {
    private let count = Mutex(0)

    var made: Int { count.withLock { $0 } }

    func add() {
        count.withLock { $0 += 1 }
    }
}

@MainActor private final class FoundLinks {
    var ids: [String] = []
}

/// The bop's read, as a page coming back asks for it: the saved read of the same bop, Apple Music's link now real.
private func readCounting(_ reads: Reads) throws -> BoppinAPI {
    let (_, body) = try Answers.answer("bop/answers/saved/v1/bops/read/known-bop.json")
    return BoppinAPI(base: BuildSettings.boppinDe) { request in
        reads.add()
        #expect(request.url == URL(string: "https://boppin.de/api/v1/bops/Ab3dE9xZ"))
        return (body, HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!)
    }
}

/// iOS may close the socket while boppin is in the background, or leave a dead one that has not said so yet.
@MainActor @Test(.timeLimit(.minutes(1)), arguments: [true, false])
func eachComingBackToAPageStillListeningAsksOnceAndOpensTheSocketAgain(closed: Bool) async throws {
    let reads = Reads()
    let before = try await Answers.bop("bop/answers/saved/v1/bops/new-song.json")
    let found = FoundLinks()
    let socket = FakeSocket(holdsOpen: !closed)
    let page = LiveBop(
        before, looking: true, api: try readCounting(reads), socket: socket.open, clock: fakeClock(at: 10)
    ) { link, _ in
        found.ids.append(link.id)
    }
    let listening = Task { await page.listen() }
    defer { listening.cancel() }
    #expect(await eventually { socket.requests.count == 1 && socket.closed == closed })
    await page.cameBack()
    #expect(reads.made == 0, "asked with no going away")

    for times in 1...2 {
        page.wentAway()
        await page.cameBack()
        #expect(reads.made == times)
        #expect(await eventually { socket.requests.count == times + 1 }, "opened no socket again")
    }
    #expect(page.bop.musicApps.first { $0.id == "apple" }?.real == true)
    #expect(found.ids == ["apple"])
    #expect(page.listening)
}

@MainActor @Test func comingBackToAPageThatStoppedListeningAsksNothing() async throws {
    let reads = Reads()
    let before = try await Answers.bop("bop/answers/saved/v1/bops/new-song.json")
    let page = LiveBop(
        before, looking: true, api: try readCounting(reads), socket: FakeSocket([try saved("done")]).open,
        clock: fakeClock(at: 10))
    await page.listen()
    page.wentAway()
    await page.cameBack()
    #expect(reads.made == 0)
    #expect(page.bop == before)
}

@MainActor @Test func aPageWithNoLookRunningAsksNothingOnComingBack() async throws {
    let reads = Reads()
    let before = try await Answers.bop("bop/answers/saved/v1/bops/known-song.json")
    let page = LiveBop(
        before, looking: false, api: try readCounting(reads), socket: FakeSocket().open, clock: fakeClock(at: 10))
    page.wentAway()
    await page.cameBack()
    #expect(reads.made == 0)
}
