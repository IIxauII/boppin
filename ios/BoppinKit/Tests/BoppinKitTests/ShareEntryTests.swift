import BoppinKit
import Foundation
import Synchronization
import Testing

private let english = Locale(identifier: "en_US")
private let german = Locale(identifier: "de_DE")
private let rickAstley = "Never Gonna Give You Up by Rick Astley\nhttps://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc"
private let madeLink = URL(string: "https://boppin.de/s/Ab3dE9xZ")!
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

/// The Share entry's clock in a test: each wait holds until the test lets that much time pass, counted from the
/// first wait's start.
private final class Moments: Sendable {
    private struct Waiting {
        let id: Int
        let until: Duration
        let wake: CheckedContinuation<Void, any Error>
    }

    private struct Timeline {
        var time = Duration.zero
        var lastID = 0
        var waiting: [Waiting] = []
        var cancelled: Set<Int> = []
    }

    private let timeline = Mutex(Timeline())

    func sleep(_ duration: Duration) async throws {
        let id = timeline.withLock { now in
            now.lastID += 1
            return now.lastID
        }
        try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { (wake: CheckedContinuation<Void, any Error>) in
                timeline.withLock { now in
                    if now.cancelled.contains(id) {
                        wake.resume(throwing: CancellationError())
                    } else {
                        now.waiting.append(Waiting(id: id, until: now.time + duration, wake: wake))
                    }
                }
            }
        } onCancel: {
            // Cancelled before it was waiting, the wait throws as soon as it starts.
            let waiting = timeline.withLock { now -> Waiting? in
                guard let index = now.waiting.firstIndex(where: { $0.id == id }) else {
                    now.cancelled.insert(id)
                    return nil
                }
                return now.waiting.remove(at: index)
            }
            waiting?.wake.resume(throwing: CancellationError())
        }
    }

    /// Lets time pass up to `time`, waking each wait that ends by then.
    func pass(to time: Duration) {
        let woken = timeline.withLock { now in
            now.time = time
            let woken = now.waiting.filter { $0.until <= time }
            now.waiting.removeAll { $0.until <= time }
            return woken
        }
        for waiting in woken { waiting.wake.resume() }
    }

    /// How long each wait still waiting waits, from the start.
    var waiting: [Duration] {
        timeline.withLock { $0.waiting.map(\.until).sorted() }
    }
}

/// Answers each request with the next of `paths`, the last one again once they run out, `after` that long on
/// `moments` when given.
private func api(answering paths: [String], sent: Sent = Sent(), after delay: Duration = .zero, on moments: Moments? = nil) throws -> BoppinAPI {
    let answers = try paths.map(Answers.answer)
    return BoppinAPI(base: BuildSettings.boppinDe) { request in
        await sent.add(request)
        let (status, body) = answers[min(await sent.requests.count, answers.count) - 1]
        if let moments { try await moments.sleep(delay) }
        return (body, HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!)
    }
}

private func api(answering path: String, sent: Sent = Sent(), after delay: Duration = .zero, on moments: Moments? = nil) throws -> BoppinAPI {
    try api(answering: [path], sent: sent, after: delay, on: moments)
}

/// Waits in real time, at most 5 s, for what the Share entry does on a task of its own.
@MainActor private func eventually(_ done: @MainActor () -> Bool) async -> Bool {
    for _ in 0..<5000 where !done() {
        try? await Task.sleep(for: .milliseconds(1))
    }
    return done()
}

@Test @MainActor func theShareEntrySendsWhatWasSharedAsItCameAndHandsOverTheShortLinkAlone() async throws {
    let sent = Sent()
    let entry = ShareEntry(api: try api(answering: "bop/answers/saved/v1/bops/new-song.json", sent: sent))
    #expect(entry.state == .bopping)

    await entry.bop(rickAstley)

    let request = try #require(await sent.requests.first)
    #expect(await sent.requests.count == 1)
    #expect(request.url == URL(string: "https://boppin.de/api/v1/bops")!)
    let sentBody = try JSONSerialization.jsonObject(with: try #require(request.httpBody)) as? [String: String]
    #expect(sentBody == ["text": rickAstley])
    #expect(!String(decoding: try #require(request.httpBody), as: UTF8.self).contains("made"))
    #expect(entry.state == .handingOver(madeLink))
    guard case .handingOver(let link) = entry.state else { return }
    #expect(link.query == nil)
}

@Test @MainActor func aWaitSaysTheMusicAppIsTakingAWhileFrom2sAndGivesUpAt15sWithTryAgain() async throws {
    let moments = Moments()
    let api = try api(answering: "bop/answers/saved/v1/bops/new-song.json", after: .seconds(20), on: moments)
    let entry = ShareEntry(api: api, sleep: moments.sleep)
    let bopping = Task { await entry.bop(rickAstley) }
    #expect(await eventually { moments.waiting == [.seconds(2), .seconds(15), .seconds(20)] })

    moments.pass(to: .milliseconds(1999))
    #expect(entry.state == .bopping)
    moments.pass(to: .seconds(2))
    #expect(await eventually { entry.state == .takingAWhile })
    moments.pass(to: .milliseconds(14999))
    #expect(entry.state == .takingAWhile)
    moments.pass(to: .seconds(15))
    await bopping.value

    #expect(entry.state == .refused(notAnswering))
    #expect(entry.canTryAgain)
    #expect(ShareEntry.says(notAnswering, locale: english) == "A music service isn't answering right now. Try again in a minute.")
    // The request is given up with the wait, not left to answer later.
    #expect(await eventually { moments.waiting.isEmpty })
}

// A request can take its time to stop once cancelled, as on iOS 26's simulator: giving up never waits for it.
@Test(.timeLimit(.minutes(1))) @MainActor func givingUpAt15sDoesntWaitForTheRequestToStop() async throws {
    let moments = Moments()
    let (status, body) = try Answers.answer("bop/answers/saved/v1/bops/new-song.json")
    let stubborn = BoppinAPI(base: BuildSettings.boppinDe) { request in
        try await Task.detached { try await moments.sleep(.seconds(20)) }.value
        return (body, HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!)
    }
    let entry = ShareEntry(api: stubborn, sleep: moments.sleep)
    let bopping = Task { await entry.bop(rickAstley) }
    #expect(await eventually { moments.waiting.count == 3 })

    moments.pass(to: .seconds(15))
    await bopping.value
    #expect(entry.state == .refused(notAnswering))
    #expect(moments.waiting == [.seconds(20)])

    moments.pass(to: .seconds(20))
    #expect(await eventually { moments.waiting.isEmpty })
    #expect(entry.state == .refused(notAnswering))
}

@Test @MainActor func anAnswerAfterTakingAWhileStillHandsOver() async throws {
    let moments = Moments()
    let api = try api(answering: "bop/answers/saved/v1/bops/new-song.json", after: .seconds(3), on: moments)
    let entry = ShareEntry(api: api, sleep: moments.sleep)
    let bopping = Task { await entry.bop(rickAstley) }
    #expect(await eventually { moments.waiting.count == 3 })

    moments.pass(to: .seconds(2))
    #expect(await eventually { entry.state == .takingAWhile })
    moments.pass(to: .seconds(3))
    await bopping.value

    #expect(entry.state == .handingOver(madeLink))
    #expect(moments.waiting.isEmpty)
}

@Test @MainActor func aQuickAnswerNeverSaysItIsTakingAWhileNorGivesUpLater() async throws {
    let moments = Moments()
    let entry = ShareEntry(api: try api(answering: "bop/answers/saved/v1/bops/new-song.json"), sleep: moments.sleep)

    await entry.bop(rickAstley)
    #expect(entry.state == .handingOver(madeLink))
    #expect(moments.waiting.isEmpty)

    moments.pass(to: .seconds(15))
    #expect(entry.state == .handingOver(madeLink))
}

@Test @MainActor func aRefusedShareHandsNothingOverAndOffersNoTryAgain() async throws {
    let entry = ShareEntry(api: try api(answering: "paste/answers/saved/v1/bops/not-a-song.json"))
    await entry.bop("https://open.spotify.com/album/4LH4d3cOWNNsVw41Gqt2kv")
    let refusal = try #require(entry.state.refusal)
    #expect(ShareEntry.says(refusal, locale: english) == "boppin converts single songs for now, not albums, playlists or artists.")
    #expect(!entry.canTryAgain)
}

@MainActor @Test func theShareEntryOffersTryAgainExactlyForTheRefusalsThatCanRetry() async throws {
    var offered: [String] = []
    let files = try Answers.files(in: "paste/answers/saved/v1/bops") + ["paste/answers/by-hand/v1/unknown-code.json", "paste/answers/by-hand/v1/app-too-old.json"]
    for file in files {
        let entry = ShareEntry(api: try api(answering: file))
        await entry.bop(rickAstley)
        guard case .refused(let refusal) = entry.state else { Issue.record("\(file) didn't refuse"); continue }
        if entry.canTryAgain { offered.append(refusal.code) }
    }
    #expect(offered.sorted() == ["aCodeNoAppKnows", "lookFailed", "musicAppNotAnswering"])
}

@MainActor @Test func noConnectionOffersTryAgain() async {
    let entry = ShareEntry(api: BoppinAPI(base: BuildSettings.boppinDe) { _ in throw URLError(.notConnectedToInternet) })
    await entry.bop(rickAstley)
    #expect(entry.state == .refused(Refusal(code: "noConnection", canRetry: true)))
    #expect(entry.canTryAgain)
}

@MainActor @Test func anAnswerThatIsntBoppinsJSONIsNotAnsweringWithTryAgain() async {
    let challenge = "<!DOCTYPE html><html><head><title>Just a moment...</title></head><body></body></html>"
    let entry = ShareEntry(api: Answers.api(status: 403, body: Data(challenge.utf8), contentType: "text/html"))
    await entry.bop(rickAstley)
    #expect(entry.state == .refused(notAnswering))
    #expect(entry.canTryAgain)
}

@MainActor @Test func tryAgainSendsWhatWasSharedOnceMoreAndHandsOver() async throws {
    let sent = Sent()
    let entry = ShareEntry(api: try api(answering: ["paste/answers/saved/v1/bops/music-app-not-answering.json", "bop/answers/saved/v1/bops/new-song.json"], sent: sent))
    await entry.bop(rickAstley)
    #expect(entry.state == .refused(notAnswering))

    await entry.tryAgain()
    #expect(await sent.texts == [rickAstley, rickAstley])
    #expect(entry.state == .handingOver(madeLink))
}

@MainActor @Test func theShareEntrysTryAgainWhereTheRefusalCantRetrySendsNothing() async throws {
    let sent = Sent()
    let entry = ShareEntry(api: try api(answering: "paste/answers/saved/v1/bops/not-a-source-music-app.json", sent: sent))
    await entry.bop("https://tidal.com/browse/track/1")
    await entry.tryAgain()
    #expect(await sent.texts == ["https://tidal.com/browse/track/1"])
}

@Test func noRefusalInTheShareEntrySaysToPasteSomething() async throws {
    var hinted = 0
    for file in try Answers.files(in: "paste/answers/saved/v1/bops") {
        let refusal = try await Answers.refusal(file)
        if refusal.pasteInstead != nil { hinted += 1 }
        for locale in [english, german] {
            let said = ShareEntry.says(refusal, locale: locale)
            #expect(said == Texts.says(refusal, locale: locale, withHint: false), "\(file)")
            #expect(!said.contains("Paste") && !said.contains("Füg") && !said.contains("search for a song"), "\(file): \(said)")
        }
    }
    // The saved answers do hold hints to leave out.
    #expect(hinted > 0)
}

private func notASourceMusicApp(_ name: String) -> Refusal {
    let sources = ["Spotify", "Apple Music", "Deezer"].map { Refusal.SourceMusicApp(id: $0.lowercased(), name: $0) }
    return Refusal(code: "notASourceMusicApp", values: ["musicApp": name], canRetry: false, pasteInstead: .init(kind: "songLink", musicApps: sources))
}

@Test(arguments: [
    ("Amazon Music", "Amazon Music links can't be converted yet.", "Links von Amazon Music lassen sich noch nicht umwandeln."),
    ("Qobuz", "Qobuz links can't be converted yet.", "Links von Qobuz lassen sich noch nicht umwandeln."),
])
func aMusicAppBoppinCantReadIsRefusedByNameAlone(musicApp: String, inEnglish: String, inGerman: String) async throws {
    let refusal = notASourceMusicApp(musicApp)
    #expect(ShareEntry.says(refusal, locale: english) == inEnglish)
    #expect(ShareEntry.says(refusal, locale: german) == inGerman)
    #expect(Texts.says(refusal, locale: english).contains("Paste a Spotify, Apple Music or Deezer song link."))
}

@Test(arguments: [("en_US", "Close"), ("de_DE", "Schließen")])
func closeIsInTheDevicesLanguage(locale: String, expected: String) {
    var text = Texts.close
    text.locale = Locale(identifier: locale)
    #expect(String(localized: text) == expected)
}

@Test(arguments: [("en_US", "A music app is taking a while."), ("de_DE", "Eine Musik-App braucht gerade etwas länger.")])
func takingAWhileIsInTheDevicesLanguage(locale: String, expected: String) {
    var text = Texts.takingAWhile
    text.locale = Locale(identifier: locale)
    #expect(String(localized: text) == expected)
}

@Test(arguments: [("en_US", "boppin is taking a while."), ("de_DE", "boppin braucht gerade etwas länger.")])
func boppinTakingAWhileIsInTheDevicesLanguage(locale: String, expected: String) {
    var text = Texts.boppinTakingAWhile
    text.locale = Locale(identifier: locale)
    #expect(String(localized: text) == expected)
}

// What music apps hand a share sheet (#53): most a text with one link in it, some the link alone, some both.
@Test(arguments: [
    (["Never Gonna Give You Up by Rick Astley https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc"], [], "Never Gonna Give You Up by Rick Astley https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc"),
    ([], ["https://music.apple.com/de/album/x/1?i=2"], "https://music.apple.com/de/album/x/1?i=2"),
    (["Listen to this on Deezer"], ["https://deezer.com/track/3135556"], "https://deezer.com/track/3135556"),
    (["Shared from Tidal", "https://tidal.com/browse/track/1"], ["https://tidal.com/track/9"], "https://tidal.com/browse/track/1"),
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
