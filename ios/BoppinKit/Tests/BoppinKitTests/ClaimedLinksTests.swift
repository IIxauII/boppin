import BoppinKit
import Foundation
import Synchronization
import Testing

// MARK: Which addresses are claimed

private struct AddressCases: Decodable {
    struct Case: Decodable {
        let builds: [String]
        let address: String
        let kind: String

        enum CodingKeys: String, CodingKey {
            case builds, address, kind = "is"
        }
    }

    let cases: [Case]
}

/// What the boppin app makes of an address iOS hands it. Apple's claim file is held against the same cases by
/// `../worker/test/apple-claim.test.ts`.
@Test func boppinLinkAddressesFollowTheRuleCases() throws {
    let file = Answers.libs.appending(path: "bop/cases/boppin-link-addresses.json")
    let cases = try JSONDecoder().decode(AddressCases.self, from: Data(contentsOf: file)).cases.filter { $0.builds.contains("ios") }
    #expect(cases.count > 20)
    for rule in cases {
        let link = ClaimedLink(try #require(URL(string: rule.address)))
        let read = link.map { $0.browserOnly ? "opened without Auto-open" : "claimed" } ?? "left to the browser"
        #expect(read == rule.kind, "\(rule.address)")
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

/// Its paths and query items are written by `mise run //libs/bop:addresses`, as `BoppinLinkAddresses` is.
@Test func theClaimFileNamesTheBoppinApp() throws {
    let file = Answers.libs.deletingLastPathComponent().appending(path: "website/public/.well-known/apple-app-site-association")
    let claim = try JSONDecoder().decode(ClaimFile.self, from: Data(contentsOf: file))
    #expect(claim.applinks.details.map(\.appIDs) == [["UH6472V43Q.boppin"]])
}

@Test func theBoppinAppClaimsBoppinDe() throws {
    let file = Answers.libs.deletingLastPathComponent().appending(path: "ios/App/Boppin.entitlements")
    let entitlements = try PropertyListSerialization.propertyList(from: Data(contentsOf: file), format: nil) as? [String: Any]
    #expect(entitlements?["com.apple.developer.associated-domains"] as? [String] == ["applinks:boppin.de"])
}

// MARK: The Auto-open rule

private struct AutoOpenCases: Decodable {
    struct Case: Decodable {
        let builds: [String]
        let savedMusicApp: String?
        let who: String
        let linkFor: String
        let link: String
        let foundAtS: Double
        let away: Away?
        let then: String
    }

    struct Away: Decodable {
        let leftAtS: Double
        let backAtS: Double
    }

    let cases: [Case]
}

/// `foundAtS` is when the page takes the link, on coming back too: leaving boppin cancels nothing
/// (`aRealLinkTakenOnComingBackWithin10sIsAutoOpened`).
@Test func autoOpenFollowsTheRuleCases() throws {
    let file = Answers.libs.appending(path: "bop/cases/auto-open.json")
    let cases = try JSONDecoder().decode(AutoOpenCases.self, from: Data(contentsOf: file)).cases.filter { $0.builds.contains("ios") }
    #expect(cases.count >= 17)
    for rule in cases {
        let link = MusicAppLink(id: rule.linkFor, name: rule.linkFor, url: URL(string: "https://example.com/\(rule.link)")!, real: rule.link == "real")
        let opens = AutoOpen.opens(link, foundAt: rule.foundAtS, savedMusicApp: rule.savedMusicApp, maker: rule.who == "Maker")
        let away = rule.away.map { ", away \($0.leftAtS) to \($0.backAtS) s" } ?? ""
        #expect(opens == (rule.then == "auto-open"), "\(rule.who), saved \(rule.savedMusicApp ?? "none"), \(rule.link) link for \(rule.linkFor) at \(rule.foundAtS) s\(away)")
    }
}

// MARK: The read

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
    #expect(Texts.says(refusal, locale: Locale(identifier: "en"), withHint: false) == "That boppin link doesn't exist any more.")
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

// MARK: Opening a Claimed link

/// A socket that sends `messages` and closes.
private func socket(_ messages: [String] = []) -> LiveBop.Socket {
    { _ in
        let stream = AsyncThrowingStream<Data, any Error> { continuation in
            for message in messages { continuation.yield(Data(message.utf8)) }
            continuation.finish()
        }
        return LiveBop.Connection(messages: stream, close: {})
    }
}

/// Every message arrives `at` seconds after the link was opened; the 35 s never come.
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
    at seconds: Double = 1
) throws -> (opening: ClaimedLinkOpening, opened: Opened) {
    let opened = Opened()
    let opening = ClaimedLinkOpening(
        ClaimedLink(URL(string: address)!)!,
        savedMusicApp: saved.map { MusicApp(id: $0, name: $0.capitalized) },
        api: try api ?? Answers.api(answering: "\(read)/\(answer).json"),
        socket: socket(messages),
        clock: { clock(at: seconds) },
        openMusicApp: { opened.urls.append($0) }
    )
    return (opening, opened)
}

@MainActor private func bopPage(of opening: ClaimedLinkOpening) throws -> LiveBop {
    guard let page = opening.state.bopPage else { throw Answers.Unreadable(path: "no Bop page") }
    return page
}

/// The first screen's Paste box, which runs a Claimed link's wait under its screen.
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

/// Apple's claim takes an item repeated with an empty value: the boppin app opens it as boppin.de does, with no Auto-open.
@MainActor @Test func aBrowserOnlyLinkShowsTheBopPageWithNoAutoOpen() async throws {
    let (opening, opened) = try claimedLink("known-bop", saved: "deezer", address: "https://boppin.de/s/Ab3dE9xZ?made=&made=1")
    #expect(opening.link.browserOnly)
    #expect(opening.savedMusicApp == nil)
    await firstScreen().open(opening)
    #expect(opened.urls.isEmpty)
    _ = try bopPage(of: opening)
}

@MainActor @Test func aSearchLinkForTheSavedMusicAppShowsTheBopPage() async throws {
    let (opening, opened) = try claimedLink("known-bop", saved: "tidal")
    await firstScreen().open(opening)
    #expect(opened.urls.isEmpty)
    _ = try bopPage(of: opening)
}

private let appleFound = #"{"type":"link","links":[{"id":"apple","url":"https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421"}]}"#

@MainActor @Test func aRealLinkFoundWithin10sIsAutoOpened() async throws {
    let (opening, opened) = try claimedLink("starts-recheck", saved: "apple", messages: [appleFound], at: 9.9)
    await firstScreen().open(opening)
    #expect(opened.urls.isEmpty)
    try await bopPage(of: opening).listen()
    #expect(opened.urls == [URL(string: "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421")!])
}

@MainActor @Test func aRealLinkFoundAt10sFillsTheBopPageWithNoAutoOpen() async throws {
    let (opening, opened) = try claimedLink("starts-recheck", saved: "apple", messages: [appleFound], at: 10)
    await firstScreen().open(opening)
    let page = try bopPage(of: opening)
    await page.listen()
    #expect(opened.urls.isEmpty)
    #expect(page.bop.musicApps.first { $0.id == "apple" }?.real == true)
}

/// The socket closed while the person was away: the read on coming back finds Apple Music's real link, taken then.
@MainActor @Test func aRealLinkTakenOnComingBackWithin10sIsAutoOpened() async throws {
    let reads = Mutex(0)
    let (_, looking) = try Answers.answer("\(read)/starts-recheck.json")
    let (_, found) = try Answers.answer("\(read)/known-bop.json")
    let api = BoppinAPI(base: BuildSettings.boppinDe) { request in
        let first = reads.withLock { count in
            count += 1
            return count == 1
        }
        return (first ? looking : found, HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!)
    }
    let (opening, opened) = try claimedLink("", saved: "apple", api: api, at: 7)
    await firstScreen().open(opening)
    let page = try bopPage(of: opening)
    await page.listen()
    #expect(opened.urls.isEmpty)
    page.wentAway()
    await page.cameBack()
    #expect(reads.withLock { $0 } == 2)
    #expect(opened.urls == [URL(string: "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421")!])
}

/// The screen closes and the first screen's note says why, with what to paste instead, as every refusal there does.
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
    #expect(Texts.says(refusal, locale: Locale(identifier: "en")) == "That boppin link doesn't exist any more. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.")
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
    #expect(box.told == [.openingIn("Deezer"), .refused(.noConnection), .openingIn("Deezer")])
    #expect(opened.urls == [URL(string: "https://www.deezer.com/track/14408104")!])
    _ = try bopPage(of: opening)
}

@MainActor @Test func theNoteGoesAtTheFirstChangeToTheBox() async throws {
    let (opening, _) = try claimedLink("", saved: nil, api: BoppinAPI(base: BuildSettings.boppinDe) { _ in throw URLError(.notConnectedToInternet) })
    let box = firstScreen()
    await box.open(opening)
    #expect(box.state.refusal == .noConnection)
    box.text = "n"
    await box.changed(from: "", to: "n")
    #expect(box.state == .ready)
    #expect(!box.canTryAgain)
    #expect(!box.refusedClaimedLink)
}

/// A Claimed link over the Maker's Bop page closes it: its screen sits right over the first screen.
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
