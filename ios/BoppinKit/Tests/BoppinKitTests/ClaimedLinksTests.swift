import BoppinKit
import Foundation
import Synchronization
import Testing

private struct AddressCase: Decodable {
    let address: String
    let kind: String

    enum CodingKeys: String, CodingKey {
        case address
        case kind = "is"
    }
}

@Test func boppinLinkAddressesFollowTheRuleCases() throws {
    let cases: [AddressCase] = try Answers.ruleCases("bop/cases/boppin-link-addresses.json")
    #expect(cases.count > 20)
    for rule in cases {
        let link = ClaimedLink(try #require(URL(string: rule.address)))
        switch rule.kind {
        case "claimed": #expect(link?.neverAutoOpens == false, "\(rule.address)")
        case "claimed without Auto-open", "opened without Auto-open":
            #expect(link?.neverAutoOpens == true, "\(rule.address)")
        case "left to the browser": #expect(link == nil, "\(rule.address)")
        default: Issue.record("no rule knows \(rule.kind)")
        }
    }
}

@Test func aBopsShortLinkIsReadWithItsShareID() throws {
    #expect(ClaimedLink(try #require(URL(string: "https://boppin.de/s/Ab3dE9xZ?utm_source=chat")))?.id == "Ab3dE9xZ")
}

private struct ClaimFile: Decodable {
    struct AppLinks: Decodable { let details: [Detail] }
    struct Detail: Decodable { let appIDs: [String] }

    let applinks: AppLinks
}

@Test func theClaimFileNamesTheBoppinApp() throws {
    let file = Answers.libs.deletingLastPathComponent().appending(
        path: "website/public/.well-known/apple-app-site-association")
    let claim = try JSONDecoder().decode(ClaimFile.self, from: Data(contentsOf: file))
    #expect(claim.applinks.details.map(\.appIDs) == [["UH6472V43Q.boppin"]])
}

func boppinAppEntitlement(_ name: String) throws -> [String]? {
    let file = Answers.libs.deletingLastPathComponent().appending(path: "ios/App/Boppin.entitlements")
    let entitlements =
        try PropertyListSerialization.propertyList(from: Data(contentsOf: file), format: nil) as? [String: Any]
    return entitlements?[name] as? [String]
}

@Test func theBoppinAppClaimsBoppinDe() throws {
    #expect(try boppinAppEntitlement("com.apple.developer.associated-domains") == ["applinks:boppin.de"])
}

private let read = "bop/answers/saved/v1/bops/read"

@Test func aClaimedLinkReadsItsBop() async throws {
    let answer = try await Answers.api(answering: "\(read)/known-bop.json").readBop("Ab3dE9xZ").get()
    #expect(answer.bop.id == "Ab3dE9xZ")
    #expect(answer.bop.title == "Never Gonna Give You Up")
    #expect(answer.bop.shortLink == URL(string: "https://boppin.de/s/Ab3dE9xZ"))
    #expect(answer.bop.musicApps.first { $0.id == "deezer" }?.real == true)
    #expect(!answer.looking)
}

@Test func aReadThatStartsAReCheckSaysItIsLooking() async throws {
    let answer = try await Answers.api(answering: "\(read)/starts-recheck.json").readBop("Ab3dE9xZ").get()
    #expect(answer.looking)
    #expect(answer.bop.musicApps.first { $0.id == "apple" }?.real == false)
}

@Test func aMissingBopIsRefusedWithNoTryAgain() async throws {
    let result = try await Answers.api(answering: "\(read)/no-such-bop.json").readBop("AAAAAAAA")
    guard case .failure(let refusal) = result else {
        Issue.record("a missing bop wasn't refused")
        return
    }
    #expect(refusal.code == "noSuchBop")
    #expect(!refusal.canRetry)
    #expect(
        Texts.says(refusal, locale: Locale(identifier: "en"), withHint: false)
            == "That boppin link doesn't exist any more.")
}

@Test func aReadWithNoConnectionCanBeTriedAgain() async {
    let api = BoppinAPI(base: BuildSettings.boppinDe) { _ in throw URLError(.notConnectedToInternet) }
    #expect(await api.readBop("Ab3dE9xZ") == .failure(.noConnection))
}

@Test func theReadAsksForTheBopByItsShareID() async throws {
    let asked = Mutex<[URLRequest]>([])
    let (_, body) = try Answers.answer("\(read)/known-bop.json")
    let api = BoppinAPI(base: BuildSettings.boppinDe) { request in
        asked.withLock { $0.append(request) }
        return (body, HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!)
    }
    _ = await api.readBop("Ab3dE9xZ")
    let request = try #require(asked.withLock { $0.first })
    #expect(request.httpMethod == "GET")
    #expect(request.url == URL(string: "https://boppin.de/api/v1/bops/Ab3dE9xZ"))
    #expect(request.value(forHTTPHeaderField: "Accept") == "application/json")
    #expect(request.value(forHTTPHeaderField: "User-Agent") == Boppin.userAgent)
}

@Test func theReadSafelyEncodesPathSeparatorsAndRejectsDotSegments() async throws {
    let asked = Mutex<[URLRequest]>([])
    let (_, body) = try Answers.answer("\(read)/known-bop.json")
    let api = BoppinAPI(base: BuildSettings.boppinDe) { request in
        asked.withLock { $0.append(request) }
        return (body, HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!)
    }
    for bad in ["", ".", ".."] {
        #expect(await api.readBop(bad) == .failure(.notBoppinsAnswer))
    }
    #expect(asked.withLock { $0.isEmpty })

    _ = await api.readBop("../other")
    let request = try #require(asked.withLock { $0.first })
    #expect(request.url?.absoluteString == "https://boppin.de/api/v1/bops/..%2Fother")
}

private func socket(_ messages: [String] = []) -> LiveBop.Socket {
    { _ in
        let stream = AsyncThrowingStream<Data, any Error> { continuation in
            for message in messages + [#"{"type":"done"}"#] { continuation.yield(Data(message.utf8)) }
            continuation.finish()
        }
        return LiveBop.Connection(messages: stream, close: {})
    }
}

private func clock(at seconds: Double) -> LiveBop.Clock {
    LiveBop.Clock(elapsed: { seconds }, wait: { _ in try? await Task.sleep(for: .seconds(3600)) })
}

@MainActor private final class Opened {
    var urls: [URL] = []
}

@MainActor private func claimedLink(
    _ answer: String,
    saved: String?,
    address: String = "https://boppin.de/s/Ab3dE9xZ",
    api: BoppinAPI? = nil,
    messages: [String] = [],
    isAway: Bool = false,
    at seconds: Double = 1
) throws -> (opening: ClaimedLinkOpening, opened: Opened) {
    let opened = Opened()
    let opening = ClaimedLinkOpening(
        ClaimedLink(URL(string: address)!)!,
        savedMusicApp: saved.map { MusicApp(id: $0, name: $0.capitalized) },
        api: try api ?? Answers.api(answering: "\(read)/\(answer).json"),
        socket: socket(messages),
        clock: { clock(at: seconds) },
        isAway: { isAway },
        openMusicApp: { opened.urls.append($0) }
    )
    return (opening, opened)
}

@MainActor private func bopPage(of opening: ClaimedLinkOpening) throws -> LiveBop {
    guard let page = opening.state.bopPage else { throw Answers.Unreadable(path: "no Bop page") }
    return page
}

@MainActor private func firstScreen() -> PasteBox {
    PasteBox(makeBop: { _ in .refused(.noConnection) })
}

@MainActor @Test func aRealLinkForTheSavedMusicAppIsAutoOpenedAndTheBopPageStays() async throws {
    let (opening, opened) = try claimedLink("known-bop", saved: "deezer")
    let box = firstScreen()
    await box.open(opening)
    #expect(opened.urls == [URL(string: "https://www.deezer.com/track/14408104")!])
    #expect(try bopPage(of: opening).bop.title == "Never Gonna Give You Up")
    #expect(box.state == .received)
    #expect(box.claimed === opening)
}

@MainActor @Test func withNoSavedMusicAppTheBopPageShows() async throws {
    let (opening, opened) = try claimedLink("known-bop", saved: nil)
    await firstScreen().open(opening)
    #expect(opened.urls.isEmpty)
    _ = try bopPage(of: opening)
}

@MainActor @Test func anItemRepeatedWithAnEmptyValueShowsTheBopPageWithNoAutoOpen() async throws {
    let (opening, opened) = try claimedLink(
        "known-bop", saved: "deezer", address: "https://boppin.de/s/Ab3dE9xZ?made=&made=1")
    #expect(opening.link.neverAutoOpens)
    #expect(opening.savedMusicApp == nil)
    await firstScreen().open(opening)
    #expect(opened.urls.isEmpty)
    _ = try bopPage(of: opening)
}

@MainActor @Test func aLinkWhose10sAreOverShowsTheBopPageWithNoAutoOpen() async throws {
    let (opening, opened) = try claimedLink(
        "known-bop", saved: "deezer", address: "https://boppin.de/s/Ab3dE9xZ?waited=1")
    let box = firstScreen()
    await box.open(opening)
    #expect(opened.urls.isEmpty)
    #expect(box.told == [.bopping])
    _ = try bopPage(of: opening)
}

@MainActor @Test func aRealLinkFoundAfterThe10sFillsTheBopPageWithNoAutoOpen() async throws {
    let (opening, opened) = try claimedLink(
        "starts-recheck", saved: "apple", address: "https://boppin.de/s/Ab3dE9xZ?waited=1", messages: [appleFound])
    await firstScreen().open(opening)
    let page = try bopPage(of: opening)
    await page.listen()
    #expect(opened.urls.isEmpty)
    #expect(page.bop.musicApps.first { $0.id == "apple" }?.real == true)
}

@MainActor @Test func aSearchLinkForTheSavedMusicAppShowsTheBopPage() async throws {
    let (opening, opened) = try claimedLink("known-bop", saved: "tidal")
    await firstScreen().open(opening)
    #expect(opened.urls.isEmpty)
    _ = try bopPage(of: opening)
}

private let appleFound =
    #"{"type":"link","links":[{"id":"apple","url":"https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421"}]}"#

@MainActor @Test func aRealLinkFoundWithin10sIsAutoOpened() async throws {
    let (opening, opened) = try claimedLink("starts-recheck", saved: "apple", messages: [appleFound], at: 9.9)
    await firstScreen().open(opening)
    #expect(opened.urls.isEmpty)
    try await bopPage(of: opening).listen()
    #expect(
        opened.urls == [
            URL(string: "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421")!
        ])
}

@MainActor @Test func aRealLinkFoundAt10sFillsTheBopPageWithNoAutoOpen() async throws {
    let (opening, opened) = try claimedLink("starts-recheck", saved: "apple", messages: [appleFound], at: 10)
    await firstScreen().open(opening)
    let page = try bopPage(of: opening)
    await page.listen()
    #expect(opened.urls.isEmpty)
    #expect(page.bop.musicApps.first { $0.id == "apple" }?.real == true)
}

@MainActor @Test func aRealLinkTakenOnComingBackWithin10sIsAutoOpened() async throws {
    let reads = Mutex(0)
    let (_, looking) = try Answers.answer("\(read)/starts-recheck.json")
    let (_, found) = try Answers.answer("\(read)/known-bop.json")
    let api = BoppinAPI(base: BuildSettings.boppinDe) { request in
        let first = reads.withLock { count in
            count += 1
            return count == 1
        }
        return (
            first ? looking : found,
            HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
        )
    }
    let (opening, opened) = try claimedLink("", saved: "apple", api: api, at: 7)
    await firstScreen().open(opening)
    let page = try bopPage(of: opening)
    page.wentAway()
    await page.cameBack()
    #expect(reads.withLock { $0 } == 2)
    #expect(
        opened.urls == [
            URL(string: "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421")!
        ])
}

@MainActor @Test func aRealLinkStoredInABopReadWhileAwayIsAutoOpenedOnComingBackInTime() async throws {
    for (back, opens) in [(0.0, true), (AutoOpen.within, false)] {
        let (opening, opened) = try claimedLink("known-bop", saved: "deezer", isAway: true, at: back)
        await firstScreen().open(opening)
        #expect(opened.urls.isEmpty, "opened while the person was away")
        try await bopPage(of: opening).cameBack()
        #expect(opened.urls.isEmpty != opens, "back at \(back) s")
    }
}

private struct AutoOpenCase: Decodable {
    let savedMusicApp: String?
    let who: String
    let linkFor: String
    let link: String
    let foundAtS: Double
    let away: Away?
    let then: String

    struct Away: Decodable {
        let leftAtS: Double
        let backAtS: Double
    }

    var says: String {
        let left = away.map { ", away \($0.leftAtS) to \($0.backAtS) s" } ?? ""
        return "\(who), saved \(savedMusicApp ?? "none"), \(link) link for \(linkFor) at \(foundAtS) s\(left)"
    }
}

@MainActor @Test(.timeLimit(.minutes(1))) func autoOpenFollowsTheRuleCases() async throws {
    let cases: [AutoOpenCase] = try Answers.ruleCases("bop/cases/auto-open.json")
    #expect(cases.count >= 17)
    for rule in cases {
        let opens = try await rule.who == "Maker" ? opensForTheMaker(rule) : opensForAReceiver(rule)
        #expect(opens == (rule.then == "auto-open"), "\(rule.says)")
    }
}

private func opensForTheMaker(_ rule: AutoOpenCase) -> Bool {
    let link = MusicAppLink(
        id: rule.linkFor, name: rule.linkFor, url: URL(string: "https://example.com/track/1")!,
        real: rule.link == "real")
    return AutoOpen.opens(link, foundAt: rule.foundAtS, savedMusicApp: rule.savedMusicApp, maker: true)
}

@MainActor private func opensForAReceiver(_ rule: AutoOpenCase) async throws -> Bool {
    let time = PageTime()
    let socket = OpenSocket()
    let stored = rule.link == "real" && rule.foundAtS == 0
    let (opening, opened) = try await openedLink(
        bopRead(where: rule.linkFor, shows: stored ? "real link" : "search link"), saved: rule.savedMusicApp, on: time,
        over: socket
    )
    let page = try bopPage(of: opening)
    let listening = Task { await page.listen() }
    defer { listening.cancel() }
    #expect(await eventually { socket.opened == 1 }, "\(rule.says): never listened")

    let sent = rule.link == "real" && !stored
    let sentWhileAway = sent && rule.foundAtS == rule.away?.backAtS
    if let away = rule.away {
        time.pass(to: away.leftAtS)
        page.wentAway()
        if sentWhileAway { try await send(rule.linkFor, on: socket, to: page) }
        #expect(opened.urls.isEmpty, "\(rule.says): opened while the person was away")
        time.pass(to: away.backAtS)
        await page.cameBack()
        #expect(await eventually { socket.opened == 2 }, "\(rule.says): opened no socket again")
    }
    time.pass(to: rule.foundAtS)
    if sent, !sentWhileAway { try await send(rule.linkFor, on: socket, to: page) }
    return !opened.urls.isEmpty
}

@MainActor private func openedLink(_ read: Data, saved: String?, on time: PageTime, over socket: OpenSocket) async -> (
    opening: ClaimedLinkOpening, opened: Opened
) {
    let opened = Opened()
    let opening = ClaimedLinkOpening(
        ClaimedLink(URL(string: "https://boppin.de/s/Ab3dE9xZ")!)!,
        savedMusicApp: saved.map { MusicApp(id: $0, name: $0) },
        api: Answers.api(status: 200, body: read),
        socket: socket.open,
        clock: { time.clock() },
        openMusicApp: { opened.urls.append($0) }
    )
    await firstScreen().open(opening)
    return (opening, opened)
}

@MainActor private func send(_ musicApp: String, on socket: OpenSocket, to page: LiveBop) async throws {
    try socket.send(["type": "link", "links": [["id": musicApp, "url": "https://example.com/track/1"]]])
    #expect(
        await eventually { page.bop.musicApps.contains { $0.id == musicApp && $0.real } },
        "the page took no link for \(musicApp)")
}

@MainActor @Test(.timeLimit(.minutes(1))) func aLinkSentWhileAwayIsKeptWhateverEndsBeforeTheyComeBack() async throws {
    let endings:
        [(name: String, end: @MainActor (OpenSocket, PageTime) throws -> Void, listensOn: Bool, backAtS: Double)] = [
            ("the look's done", { socket, _ in try socket.send(["type": "done"]) }, false, AutoOpen.within - 5),
            ("a closed socket", { socket, _ in socket.close() }, true, AutoOpen.within - 5),
            ("the end of its time", { _, time in time.pass(to: LiveLinks.listenFor) }, false, LiveLinks.listenFor + 5),
        ]
    for (name, end, listensOn, backAtS) in endings {
        let time = PageTime()
        let socket = OpenSocket()
        let (opening, opened) = try await openedLink(
            bopRead(where: "deezer", shows: "search link"), saved: "deezer", on: time, over: socket)
        let page = try bopPage(of: opening)
        let listening = Task { await page.listen() }
        defer { listening.cancel() }
        #expect(await eventually { time.waitedFor && socket.opened == 1 }, "\(name): never listened")

        time.pass(to: 2)
        page.wentAway()
        time.pass(to: 3)
        try await send("deezer", on: socket, to: page)
        try end(socket, time)
        #expect(await eventually { page.listening == listensOn }, "\(name)")
        #expect(opened.urls.isEmpty, "\(name): opened while the person was away")

        time.pass(to: backAtS)
        await page.cameBack()
        #expect(page.bop.musicApps.contains { $0.id == "deezer" && $0.real }, "\(name): not kept")
        #expect(opened.urls.isEmpty != (backAtS < AutoOpen.within), "\(name): back at \(backAtS) s")
    }
}

@MainActor @Test func aMissingBopIsRefusedOnTheFirstScreenWithItsHintAndNoTryAgain() async throws {
    let (opening, opened) = try claimedLink("no-such-bop", saved: "deezer")
    let box = firstScreen()
    await box.open(opening)
    let refusal = try #require(box.state.refusal)
    #expect(refusal.code == "noSuchBop")
    #expect(box.claimed == nil)
    #expect(box.refusedClaimedLink)
    #expect(!box.canTryAgain)
    #expect(box.text.isEmpty)
    #expect(box.told == [.openingIn("Deezer"), .refused(refusal)])
    #expect(
        Texts.says(refusal, locale: Locale(identifier: "en"))
            == "That boppin link doesn't exist any more. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link."
    )
    #expect(opened.urls.isEmpty)

    await box.tryAgain()
    #expect(box.state.refusal == refusal)
    #expect(box.claimed == nil)
}

@MainActor @Test func noConnectionThenTryAgainOpensTheLinkAgainAndAutoOpens() async throws {
    let online = Mutex(false)
    let reads = Mutex(0)
    let (_, body) = try Answers.answer("\(read)/known-bop.json")
    let api = BoppinAPI(base: BuildSettings.boppinDe) { request in
        reads.withLock { $0 += 1 }
        guard online.withLock({ $0 }) else { throw URLError(.notConnectedToInternet) }
        return (body, HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!)
    }
    let (opening, opened) = try claimedLink("", saved: "deezer", api: api)
    let box = firstScreen()
    await box.open(opening)
    #expect(box.state.refusal == .noConnection)
    #expect(box.canTryAgain)
    #expect(box.claimed == nil)

    online.withLock { $0 = true }
    await box.tryAgain()
    #expect(reads.withLock { $0 } == 2)
    #expect(box.claimed === opening)
    #expect(box.state == .received)
    #expect(box.told == [.openingIn("Deezer"), .tryAgain, .openingIn("Deezer")])
    #expect(opened.urls == [URL(string: "https://www.deezer.com/track/14408104")!])
    _ = try bopPage(of: opening)
}

@MainActor @Test func theNoteGoesAtTheFirstChangeToTheBox() async throws {
    let (opening, _) = try claimedLink(
        "", saved: nil, api: BoppinAPI(base: BuildSettings.boppinDe) { _ in throw URLError(.notConnectedToInternet) })
    let box = firstScreen()
    await box.open(opening)
    #expect(box.state.refusal == .noConnection)
    box.text = "n"
    await box.changed(from: "", to: "n")
    #expect(box.state == .ready)
    #expect(!box.canTryAgain)
    #expect(!box.refusedClaimedLink)
}

@MainActor @Test func aClaimedLinkOverABopPageRebuildsTheScreen() async throws {
    let box = PasteBox(api: try Answers.api(answering: "bop/answers/saved/v1/bops/new-song.json"))
    box.text = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
    await box.changed(from: "", to: box.text)
    #expect(box.state.made != nil)
    let arrivals = box.arrivals
    let (opening, _) = try claimedLink("known-bop", saved: nil)
    await box.open(opening)
    #expect(box.arrivals == arrivals + 1)
    #expect(box.state == .received)
    #expect(box.text.isEmpty)
}
