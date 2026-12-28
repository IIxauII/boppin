import Foundation
import Testing
import UniformTypeIdentifiers

@testable import BoppinKit

private let english = Locale(identifier: "en_US")
private let german = Locale(identifier: "de_DE")
private let rickAstley =
    "Never Gonna Give You Up by Rick Astley\nhttps://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc"
private let cover = URL(string: "https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673")!
private let coverBytes = Data([0xFF, 0xD8, 0xFF, 0xE0])
private let made = ShareCard.HandOver(
    link: URL(string: "https://boppin.de/s/Ab3dE9xZ")!, title: "Never Gonna Give You Up", artist: "Rick Astley",
    cover: cover)
private let notAnswering = Refusal(code: "musicAppNotAnswering", canRetry: true)

private actor Sent {
    var requests: [URLRequest] = []
    func add(_ request: URLRequest) { requests.append(request) }
    var texts: [String] {
        requests.compactMap { request in
            request.httpBody.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: String] }?["text"]
        }
    }
}

private func api(
    answering paths: [String], sent: Sent = Sent(), after delay: Duration = .zero, on moments: Moments? = nil
) throws -> BoppinAPI {
    let answers = try paths.map(Answers.answer)
    return BoppinAPI(base: BuildSettings.boppinDe) { request in
        await sent.add(request)
        let (status, body) = answers[min(await sent.requests.count, answers.count) - 1]
        if let moments { try await moments.sleep(delay) }
        return (body, HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!)
    }
}

private func api(answering path: String, sent: Sent = Sent(), after delay: Duration = .zero, on moments: Moments? = nil)
    throws -> BoppinAPI
{
    try api(answering: [path], sent: sent, after: delay, on: moments)
}

@Test @MainActor func theShareCardSendsWhatWasSharedAsItCameAndHandsOverTheShortLinkAlone() async throws {
    let sent = Sent()
    let card = ShareCard(api: try api(answering: "bop/answers/saved/v1/bops/new-song.json", sent: sent))
    #expect(card.state == .bopping)

    await card.bop(rickAstley)

    let request = try #require(await sent.requests.first)
    #expect(await sent.requests.count == 1)
    #expect(request.url == URL(string: "https://boppin.de/api/v1/bops")!)
    let sentBody = try JSONSerialization.jsonObject(with: try #require(request.httpBody)) as? [String: String]
    #expect(sentBody == ["text": rickAstley])
    #expect(!String(decoding: try #require(request.httpBody), as: UTF8.self).contains("made"))
    guard case .handingOver(let handOver) = card.state else {
        Issue.record("no hand-over, but \(card.state)")
        return
    }
    #expect(handOver.link == URL(string: "https://boppin.de/s/Ab3dE9xZ")!)
    #expect(handOver.link.query == nil)
}

@Test @MainActor func handingOverCarriesTheSongsTitleAndArtistBesideTheShortLink() async throws {
    let card = ShareCard(api: try api(answering: "bop/answers/saved/v1/bops/known-song.json"))
    await card.bop(rickAstley)
    guard case .handingOver(let handOver) = card.state else {
        Issue.record("no hand-over, but \(card.state)")
        return
    }
    #expect(handOver.title == "Never Gonna Give You Up")
    #expect(handOver.artist == "Rick Astley")
    #expect(handOver.cover == cover)
}

@Test @MainActor func theSecondShareSheetGetsACoverThatArrivesInTime() async throws {
    let moments = Moments()
    let card = ShareCard(
        api: try api(answering: "bop/answers/saved/v1/bops/new-song.json"), sleep: moments.sleep,
        fetchCover: { url in
            #expect(url == cover)
            try await moments.sleep(.milliseconds(300))
            return coverBytes
        })
    let picture = Task { await card.cover(of: made) }
    #expect(await eventually { moments.waiting == [.milliseconds(300), ShareCard.coverWait] })

    moments.pass(to: .milliseconds(300))
    #expect(await picture.value == coverBytes)
    #expect(await eventually { moments.waiting.isEmpty })
}

@Test(.timeLimit(.minutes(1))) @MainActor func aLateCoverIsLeftOutWithoutWaitingForItsDownloadToStop() async throws {
    let moments = Moments()
    let card = ShareCard(
        api: try api(answering: "bop/answers/saved/v1/bops/new-song.json"), sleep: moments.sleep,
        fetchCover: { _ in
            try await Task.detached { try await moments.sleep(.seconds(3)) }.value
            return coverBytes
        })
    let picture = Task { await card.cover(of: made) }
    #expect(await eventually { moments.waiting == [ShareCard.coverWait, .seconds(3)] })

    moments.pass(to: ShareCard.coverWait - .milliseconds(1))
    #expect(moments.waiting == [ShareCard.coverWait, .seconds(3)])
    moments.pass(to: ShareCard.coverWait)
    #expect(await picture.value == nil)
    #expect(moments.waiting == [.seconds(3)])
    moments.pass(to: .seconds(3))
}

@Test(.timeLimit(.minutes(1))) @MainActor func aCoverThatFailsIsLeftOutAtOnce() async throws {
    let moments = Moments()
    let card = ShareCard(
        api: try api(answering: "bop/answers/saved/v1/bops/new-song.json"), sleep: moments.sleep,
        fetchCover: { _ in
            throw URLError(.cannotConnectToHost)
        })
    // The test's clock never moves, so waiting out `coverWait` would never end.
    #expect(await card.cover(of: made) == nil)
}

@Test @MainActor func aBopWithNoCoverDownloadsNothing() async throws {
    let card = ShareCard(
        api: try api(answering: "bop/answers/saved/v1/bops/new-song.json"),
        fetchCover: { url in
            Issue.record("downloaded \(url)")
            return coverBytes
        })
    let noCover = ShareCard.HandOver(link: made.link, title: made.title, artist: made.artist)
    #expect(await card.cover(of: noCover) == nil)
}

@MainActor
@Test(arguments: [
    "file://localhost/etc/passwd",
    "http://i.scdn.co/image/cover.jpg",
    "javascript://host/%0aalert(1)",
    "https:///track/1",
])
func aNonHttpsCoverDownloadsNothing(address: String) async throws {
    let card = ShareCard(
        api: try api(answering: "bop/answers/saved/v1/bops/new-song.json"),
        fetchCover: { url in
            Issue.record("downloaded \(url)")
            return coverBytes
        })
    let badCover = ShareCard.HandOver(
        link: made.link, title: made.title, artist: made.artist, cover: try #require(URL(string: address)))
    #expect(await card.cover(of: badCover) == nil)
}

@Test @MainActor func anOversizedCoverIsDropped() async throws {
    let oversized = Data(repeating: 0, count: ShareCard.maxCoverBytes + 1)
    let card = ShareCard(
        api: try api(answering: "bop/answers/saved/v1/bops/new-song.json"),
        fetchCover: { _ in oversized })
    #expect(await card.cover(of: made) == nil)
}

@Test func coverSizeCheckRejectsOversizedHeaderOrBodyAndAllowsUnknownLength() throws {
    let unknownLength = URLResponse(
        url: cover, mimeType: "image/jpeg", expectedContentLength: -1, textEncodingName: nil)
    #expect(throws: Never.self) { try ShareCard.checkCoverSize(data: coverBytes, response: unknownLength) }

    let tooLongHeader = URLResponse(
        url: cover, mimeType: "image/jpeg", expectedContentLength: ShareCard.maxCoverBytes + 1,
        textEncodingName: nil)
    #expect(throws: URLError.self) { try ShareCard.checkCoverSize(data: coverBytes, response: tooLongHeader) }

    let tooLongBody = Data(repeating: 0, count: ShareCard.maxCoverBytes + 1)
    #expect(throws: URLError.self) { try ShareCard.checkCoverSize(data: tooLongBody, response: unknownLength) }
}

@Test func theSecondShareSheetsHeaderNamesTheTitleThenTheArtist() throws {
    let cases: [SongLineCase] = try Answers.ruleCases("bop/cases/song-line.json")
    #expect(cases.count >= 5)
    for rule in cases {
        let handOver = ShareCard.HandOver(link: made.link, title: rule.title, artist: rule.artist)
        #expect(handOver.header == rule.line)
    }
}

@Test @MainActor func theWaitShowsNoWordsAndTellsAScreenReaderBoppingThenTakingAWhileFrom2sAndGivesUpAt10sWithTryAgain()
    async throws
{
    let moments = Moments()
    let api = try api(answering: "bop/answers/saved/v1/bops/new-song.json", after: .seconds(20), on: moments)
    let card = ShareCard(api: api, sleep: moments.sleep)
    #expect(card.told.isEmpty)
    let bopping = Task { await card.bop(rickAstley) }
    #expect(await eventually { moments.waiting == [IntoTheWait.takingAWhile, IntoTheWait.givesUp, .seconds(20)] })
    #expect(card.state == .bopping)
    #expect(card.words(locale: english) == nil)
    #expect(card.told == [.bopping])

    moments.pass(to: IntoTheWait.takingAWhile - .milliseconds(1))
    #expect(card.told == [.bopping])
    moments.pass(to: IntoTheWait.takingAWhile)
    #expect(await eventually { card.told == [.bopping, .takingAWhile] })
    #expect(card.state == .bopping)
    #expect(card.words(locale: english) == nil)
    #expect(card.words(locale: german) == nil)
    #expect(Texts.spoken(.bopping, locale: english) == "bopping")
    #expect(Texts.spoken(.takingAWhile, locale: english) == "A music app is taking a while.")
    moments.pass(to: IntoTheWait.givesUp - .milliseconds(1))
    #expect(card.state == .bopping)
    moments.pass(to: IntoTheWait.givesUp)
    await bopping.value

    #expect(card.state == .refused(notAnswering))
    #expect(card.canTryAgain)
    #expect(card.words(locale: english) == "A music service isn't answering right now. Try again in a minute.")
    #expect(card.told == [.bopping, .takingAWhile, .refused(notAnswering)])
    #expect(await eventually { moments.waiting.isEmpty })
}

@Test(.timeLimit(.minutes(1))) @MainActor func givingUpAt10sDoesntWaitForTheRequestToStop() async throws {
    let moments = Moments()
    let (status, body) = try Answers.answer("bop/answers/saved/v1/bops/new-song.json")
    let stubborn = BoppinAPI(base: BuildSettings.boppinDe) { request in
        try await Task.detached { try await moments.sleep(.seconds(20)) }.value
        return (body, HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!)
    }
    let card = ShareCard(api: stubborn, sleep: moments.sleep)
    let bopping = Task { await card.bop(rickAstley) }
    #expect(await eventually { moments.waiting.count == 3 })

    moments.pass(to: IntoTheWait.givesUp)
    await bopping.value
    #expect(card.state == .refused(notAnswering))
    #expect(moments.waiting == [.seconds(20)])

    moments.pass(to: .seconds(20))
    #expect(await eventually { moments.waiting.isEmpty })
    #expect(card.state == .refused(notAnswering))
}

@Test @MainActor func anAnswerAfterTakingAWhileStillHandsOver() async throws {
    let moments = Moments()
    let api = try api(answering: "bop/answers/saved/v1/bops/new-song.json", after: .seconds(3), on: moments)
    let card = ShareCard(api: api, sleep: moments.sleep)
    let bopping = Task { await card.bop(rickAstley) }
    #expect(await eventually { moments.waiting.count == 3 })

    moments.pass(to: IntoTheWait.takingAWhile)
    #expect(await eventually { card.told == [.bopping, .takingAWhile] })
    moments.pass(to: .seconds(3))
    await bopping.value

    #expect(card.state == .handingOver(made))
    #expect(card.words() == nil)
    #expect(moments.waiting.isEmpty)
}

@Test @MainActor func aQuickAnswerNeverSaysItIsTakingAWhileNorGivesUpLater() async throws {
    let moments = Moments()
    let card = ShareCard(api: try api(answering: "bop/answers/saved/v1/bops/new-song.json"), sleep: moments.sleep)

    await card.bop(rickAstley)
    #expect(card.state == .handingOver(made))
    #expect(moments.waiting.isEmpty)

    moments.pass(to: IntoTheWait.givesUp)
    #expect(card.state == .handingOver(made))
    #expect(card.told == [.bopping])
}

@Test @MainActor func aRefusedShareHandsNothingOverAndOffersNoTryAgain() async throws {
    let card = ShareCard(api: try api(answering: "paste/answers/saved/v1/bops/not-a-song.json"))
    await card.bop("https://open.spotify.com/album/4LH4d3cOWNNsVw41Gqt2kv")
    let refusal = try #require(card.state.refusal)
    #expect(
        ShareCard.says(refusal, locale: english)
            == "boppin converts single songs for now, not albums, playlists or artists.")
    #expect(card.words(locale: english) == ShareCard.says(refusal, locale: english))
    #expect(!card.canTryAgain)
}

@MainActor @Test func theShareCardOffersTryAgainExactlyForTheRefusalsThatCanRetry() async throws {
    var offered: [String] = []
    let files =
        try Answers.files(in: "paste/answers/saved/v1/bops") + [
            "paste/answers/by-hand/v1/unknown-code.json", "paste/answers/by-hand/v1/app-too-old.json",
        ]
    for file in files {
        let card = ShareCard(api: try api(answering: file))
        await card.bop(rickAstley)
        guard case .refused(let refusal) = card.state else {
            Issue.record("\(file) didn't refuse")
            continue
        }
        if card.canTryAgain { offered.append(refusal.code) }
    }
    #expect(offered.sorted() == ["aCodeNoAppKnows", "lookFailed", "musicAppNotAnswering", "pasteLimit"])
}

@MainActor @Test func noAnswerShowsTryAgainAloneAndTellsAScreenReaderTryAgain() async {
    let card = ShareCard(api: BoppinAPI(base: BuildSettings.boppinDe) { _ in throw URLError(.notConnectedToInternet) })
    await card.bop(rickAstley)
    #expect(card.state == .refused(Refusal(code: "noConnection", canRetry: true)))
    #expect(card.canTryAgain)
    #expect(card.words(locale: english) == nil)
    #expect(card.told == [.bopping, .tryAgain])
    #expect(Texts.spoken(.tryAgain, locale: english) == "Try again")
    #expect(Texts.spoken(.tryAgain, locale: german) == "Noch mal versuchen")
}

struct LongestPasteCase: Decodable {
    let via: String
    let text: String
    let paddedTo: Int?
    let then: String

    var padded: String {
        guard let paddedTo else { return text }
        return text + String(repeating: "x", count: max(0, paddedTo - text.utf16.count))
    }
}

func longestPasteCases(via: String) throws -> [LongestPasteCase] {
    let cases: [LongestPasteCase] = try Answers.ruleCases("paste/cases/longest-paste.json")
    return cases.filter { $0.via == via }
}

@MainActor @Test func aShareFollowsTheLongestPastesRuleCases() async throws {
    let cases = try longestPasteCases(via: "share")
    #expect(cases.count >= 4)
    for rule in cases {
        let shared = rule.padded
        #expect(ShareCard.takes(shared) == (rule.then == "a wait"), "\(shared.utf16.count) code units: \(rule.then)")
    }
}

@MainActor @Test func anAnswerThatIsntBoppinsJSONIsNotAnsweringWithTryAgain() async {
    let challenge = "<!DOCTYPE html><html><head><title>Just a moment...</title></head><body></body></html>"
    let card = ShareCard(api: Answers.api(status: 403, body: Data(challenge.utf8), contentType: "text/html"))
    await card.bop(rickAstley)
    #expect(card.state == .refused(notAnswering))
    #expect(card.canTryAgain)
}

@MainActor @Test func tryAgainSendsWhatWasSharedOnceMoreAndHandsOver() async throws {
    let sent = Sent()
    let card = ShareCard(
        api: try api(
            answering: [
                "paste/answers/saved/v1/bops/music-app-not-answering.json", "bop/answers/saved/v1/bops/new-song.json",
            ], sent: sent))
    await card.bop(rickAstley)
    #expect(card.state == .refused(notAnswering))

    await card.tryAgain()
    #expect(await sent.texts == [rickAstley, rickAstley])
    #expect(card.state == .handingOver(made))
    #expect(card.told == [.bopping, .refused(notAnswering), .bopping])
}

@MainActor @Test func theShareCardsTryAgainWhereTheRefusalCantRetrySendsNothing() async throws {
    let sent = Sent()
    let card = ShareCard(api: try api(answering: "paste/answers/saved/v1/bops/not-a-source-music-app.json", sent: sent))
    await card.bop("https://tidal.com/browse/track/1")
    await card.tryAgain()
    #expect(await sent.texts == ["https://tidal.com/browse/track/1"])
}

@Test func noRefusalOnTheShareCardSaysToPasteSomething() async throws {
    var hinted = 0
    for file in try Answers.files(in: "paste/answers/saved/v1/bops") {
        let refusal = try await Answers.refusal(file)
        if refusal.pasteInstead != nil { hinted += 1 }
        for locale in [english, german] {
            let said = ShareCard.says(refusal, locale: locale)
            #expect(said == Texts.says(refusal, locale: locale, withHint: false), "\(file)")
            #expect(
                !said.contains("Paste") && !said.contains("Füg") && !said.contains("search for a song"),
                "\(file): \(said)")
        }
    }
    #expect(hinted > 0)
}

private func notASourceMusicApp(_ name: String) -> Refusal {
    let sources = ["Spotify", "Apple Music", "Deezer"].map { Refusal.SourceMusicApp(id: $0.lowercased(), name: $0) }
    return Refusal(
        code: "notASourceMusicApp", values: ["musicApp": name], canRetry: false,
        pasteInstead: .init(kind: "songLink", musicApps: sources))
}

@Test(arguments: [
    (
        "Amazon Music", "Amazon Music links can't be converted yet.",
        "Links von Amazon Music lassen sich noch nicht umwandeln."
    ),
    ("Qobuz", "Qobuz links can't be converted yet.", "Links von Qobuz lassen sich noch nicht umwandeln."),
])
func aMusicAppBoppinCantReadIsRefusedByNameAlone(musicApp: String, inEnglish: String, inGerman: String) async throws {
    let refusal = notASourceMusicApp(musicApp)
    #expect(ShareCard.says(refusal, locale: english) == inEnglish)
    #expect(ShareCard.says(refusal, locale: german) == inGerman)
    #expect(Texts.says(refusal, locale: english).contains("Paste a Spotify, Apple Music or Deezer song link."))
}

@Test(arguments: [("en_US", "Close"), ("de_DE", "Schließen")])
func closeIsInTheDevicesLanguage(locale: String, expected: String) {
    var text = Texts.close
    text.locale = Locale(identifier: locale)
    #expect(String(localized: text) == expected)
}

@Test(arguments: [
    (
        ["Never Gonna Give You Up by Rick Astley https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc"], [],
        "Never Gonna Give You Up by Rick Astley https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc"
    ),
    ([], ["https://music.apple.com/de/album/x/1?i=2"], "https://music.apple.com/de/album/x/1?i=2"),
    (["Listen to this on Deezer"], ["https://deezer.com/track/3135556"], "https://deezer.com/track/3135556"),
    (
        ["Shared from Tidal", "https://tidal.com/browse/track/1"], ["https://tidal.com/track/9"],
        "https://tidal.com/browse/track/1"
    ),
    (["  ", "USRC17607839"], [], "USRC17607839"),
    ([], [], ""),
])
func whatWasSharedGoesAsTheTextWithALinkElseTheLinkElseTheText(texts: [String], links: [String], expected: String) {
    #expect(SharedText.pick(texts: texts, links: links.map { URL(string: $0)! }) == expected)
}

private func read(_ items: [NSExtensionItem]) async -> String {
    await withCheckedContinuation { continuation in SharedText.read(items) { continuation.resume(returning: $0) } }
}

@Test func aSharedTextAndAnAttachedLinkAreReadFromTheShareSheet() async {
    let item = NSExtensionItem()
    item.attributedContentText = NSAttributedString(string: "Listen to this on Deezer")
    item.attachments = [NSItemProvider(object: URL(string: "https://deezer.com/track/3135556")! as NSURL)]
    #expect(await read([item]) == "https://deezer.com/track/3135556")
}

@Test func aSharedTextWithALinkInItIsReadAsItCame() async {
    let shared = "Never Gonna Give You Up by Rick Astley https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc"
    let item = NSExtensionItem()
    item.attachments = [NSItemProvider(object: shared as NSString)]
    #expect(await read([item]) == shared)
}

@Test func nothingSharedIsReadAsNoText() async {
    #expect(await read([]) == "")
}

@Test func aFileURLSharedAsPlainTextOrURLIsIgnored() async {
    let fileURL = URL(fileURLWithPath: "/etc/passwd") as NSURL
    for type in [UTType.plainText.identifier, UTType.url.identifier] {
        let item = NSExtensionItem()
        item.attachments = [NSItemProvider(item: fileURL, typeIdentifier: type)]
        #expect(await read([item]) == "")
    }
}

@Test func sharedDataWithinTheLimitIsDecodedAndOversizedDataIsIgnored() async {
    let small = NSExtensionItem()
    let link = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
    small.attachments = [
        NSItemProvider(item: Data(link.utf8) as NSData, typeIdentifier: UTType.plainText.identifier)
    ]
    #expect(await read([small]) == link)

    let oversized = NSExtensionItem()
    let huge = Data(repeating: 0x41, count: PasteBoxRules.longestPaste * 4 + 1)
    oversized.attachments = [
        NSItemProvider(item: huge as NSData, typeIdentifier: UTType.plainText.identifier)
    ]
    #expect(await read([oversized]) == "")
}
