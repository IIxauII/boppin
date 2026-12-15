import BoppinKit
import Foundation
import Testing

private let rickAstley = URL(string: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")!

@Test func aNewSongIsMadeWithEverythingItsBopPageShowsWhileItsLookRuns() async throws {
    let paste = try await Answers.api(answering: "bop/answers/saved/v1/bops/new-song.json").makeBop(from: rickAstley.absoluteString)
    guard case .made(let bop, let looking) = paste else { Issue.record("refused: \(paste)"); return }
    #expect(looking)
    #expect(bop.id == "Ab3dE9xZ")
    #expect(bop.shortLink == URL(string: "https://boppin.de/s/Ab3dE9xZ")!)
    #expect(bop.title == "Never Gonna Give You Up")
    #expect(bop.artist == "Rick Astley")
    #expect(bop.album == "Whenever You Need Somebody")
    #expect(bop.cover == URL(string: "https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673")!)
    #expect(bop.shown == 5)
    #expect(bop.musicApps.map(\.id) == ["spotify", "youtube", "amazon", "apple", "deezer", "tidal", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"])
    #expect(bop.musicApps.first == MusicAppLink(id: "spotify", name: "Spotify", url: rickAstley, real: true))
    #expect(bop.musicApps[1].real == false)
}

@Test func everySavedBopIsMade() async throws {
    let files = try Answers.files(in: "bop/answers/saved/v1/bops")
    #expect(files.count == 5)
    for file in files {
        let paste = try await Answers.api(answering: file).makeBop(from: rickAstley.absoluteString)
        guard case .made(let bop, _) = paste else { Issue.record("\(file) refused: \(paste)"); continue }
        // The store listing's song is the one other song among them.
        let song = file.hasSuffix("/store-listing-song.json") ? "Blade Runner Blues" : "Never Gonna Give You Up"
        #expect(bop.title == song, "\(file)")
    }
}

@Test func aKnownSongIsMadeWithNoLookRunning() async throws {
    let paste = try await Answers.api(answering: "bop/answers/saved/v1/bops/known-song.json").makeBop(from: rickAstley.absoluteString)
    guard case .made(_, let looking) = paste else { Issue.record("refused: \(paste)"); return }
    #expect(!looking)
}

@Test func aMusicAppNoBoppinAppKnowsIsTakenAsItComesInItsPlace() async throws {
    let bop = try await Answers.bop("bop/answers/by-hand/v1/bops/unknown-music-app.json")
    #expect(bop.musicApps[1] == MusicAppLink(id: "napster", name: "Napster", url: URL(string: "https://web.napster.com/track/tra.8547471")!, real: true))
    #expect(bop.musicApps.count == 12)
}

@Test func fieldsANewerWorkerAddsArePassedBy() async throws {
    let bop = try await Answers.bop("bop/answers/by-hand/v1/bops/unknown-field.json")
    #expect(bop.title == "Never Gonna Give You Up")
    #expect(bop.album == nil)
    #expect(bop.cover == nil)
    #expect(bop.musicApps.map(\.id) == ["spotify", "deezer"])
}

/// `not-a-source-music-app.json` is `notASourceMusicApp` (`../libs/paste/answers/README.md`).
private func code(ofFile file: String) -> String {
    let name = URL(fileURLWithPath: file).deletingPathExtension().lastPathComponent
    var code = ""
    for (index, word) in name.split(separator: "-").enumerated() {
        code += index == 0 ? String(word) : word.prefix(1).uppercased() + String(word.dropFirst())
    }
    return code
}

@Test func everySavedRefusalIsReadByItsCodeAndOffersTryAgainOnlyWhereItCanHelp() async throws {
    let files = try Answers.files(in: "paste/answers/saved/v1/bops")
    #expect(files.count == 15)
    var retried: [String] = []
    for file in files {
        let refusal = try await Answers.refusal(file)
        #expect(refusal.code == code(ofFile: file))
        if refusal.canRetry { retried.append(refusal.code) }
    }
    #expect(retried.sorted() == ["lookFailed", "musicAppNotAnswering"])
}

@Test func aRefusalCarriesItsValuesAndThePasteBoxHint() async throws {
    let refusal = try await Answers.refusal("paste/answers/saved/v1/bops/not-a-source-music-app.json")
    #expect(refusal.values == ["musicApp": "Tidal"])
    #expect(refusal.pasteInstead?.kind == "songLink")
    #expect(refusal.pasteInstead?.musicApps.map(\.name) == ["Spotify", "Apple Music", "Deezer", "Audiomack", "QQ Music", "Bandcamp"])
}

@Test func aCodeNoBoppinAppKnowsIsKeptAsItComesWithItsTryAgain() async throws {
    let refusal = try await Answers.refusal("paste/answers/by-hand/v1/unknown-code.json")
    #expect(refusal == Refusal(code: "aCodeNoAppKnows", values: ["musicApp": "Spotify"], canRetry: true))
}

@Test func aValueThatIsntTextIsDroppedAndTheRefusalKept() async {
    let body = #"{"refusal":{"code":"isrcNotFound","values":{"isrc":7,"musicApp":"Spotify"},"canRetry":false,"pasteInstead":null}}"#
    let paste = await Answers.api(status: 404, body: Data(body.utf8)).makeBop(from: "USXXX2600001")
    #expect(paste == .refused(Refusal(code: "isrcNotFound", values: ["musicApp": "Spotify"], canRetry: false)))
}

@Test func updateBoppinIsARefusalWithoutTryAgain() async throws {
    let refusal = try await Answers.refusal("paste/answers/by-hand/v1/app-too-old.json")
    #expect(refusal == Refusal(code: "appTooOld", canRetry: false))
}

@Test(arguments: [
    (403, "<!DOCTYPE html><html><head><title>Just a moment...</title></head><body></body></html>", "text/html"),
    (200, "<html>Sign in to the Wi-Fi</html>", "text/html"),
    (500, #"{"error":"internal"}"#, "application/json"),
    (200, #"{"bop":{"id":"Ab3dE9xZ"},"looking":false}"#, "application/json"),
    (200, "", "application/json"),
])
func anAnswerThatIsntBoppinsJSONIsAMusicAppNotAnsweringWithTryAgain(status: Int, body: String, contentType: String) async {
    let paste = await Answers.api(status: status, body: Data(body.utf8), contentType: contentType).makeBop(from: rickAstley.absoluteString)
    #expect(paste == .refused(Refusal(code: "musicAppNotAnswering", canRetry: true)))
}

@Test func noAnswerAtAllIsNoConnectionWithTryAgain() async {
    let api = BoppinAPI(base: BuildSettings.boppinDe) { _ in throw URLError(.notConnectedToInternet) }
    #expect(await api.makeBop(from: rickAstley.absoluteString) == .refused(Refusal(code: "noConnection", canRetry: true)))
}

private actor Sent {
    var requests: [URLRequest] = []
    func add(_ request: URLRequest) { requests.append(request) }
}

@Test func aPasteGoesToTheWorkerAsItCameFromTheBoppinApp() async throws {
    let sent = Sent()
    let (status, body) = try Answers.answer("bop/answers/saved/v1/bops/new-song.json")
    let api = BoppinAPI(base: URL(string: "http://127.0.0.1:8787")!) { request in
        await sent.add(request)
        return (body, HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!)
    }
    let shared = "  Never Gonna Give You Up by Rick Astley\nhttps://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc  "
    _ = await api.makeBop(from: shared)

    let request = try #require(await sent.requests.first)
    #expect(await sent.requests.count == 1)
    #expect(request.httpMethod == "POST")
    #expect(request.url == URL(string: "http://127.0.0.1:8787/api/v1/bops")!)
    #expect(request.value(forHTTPHeaderField: "User-Agent") == "boppin-ios")
    #expect(request.value(forHTTPHeaderField: "Content-Type") == "application/json")
    let sentBody = try JSONSerialization.jsonObject(with: try #require(request.httpBody)) as? [String: String]
    #expect(sentBody == ["text": shared])
}

@Test func copyAndShareGiveTheShortLinkAlone() async throws {
    let passOn = PassOn(try await Answers.bop("bop/answers/saved/v1/bops/new-song.json"))
    #expect(passOn.link == URL(string: "https://boppin.de/s/Ab3dE9xZ")!)
    #expect(passOn.clipboardText == "https://boppin.de/s/Ab3dE9xZ")
}

@Test func theBopPagesShareSheetHeaderNamesTheTitleThenTheArtist() async throws {
    let passOn = PassOn(try await Answers.bop("bop/answers/saved/v1/bops/new-song.json"))
    #expect(passOn.header == "Never Gonna Give You Up – Rick Astley")
}

private struct SongLineCases: Decodable {
    struct Case: Decodable {
        let builds: [String]
        let title: String
        let artist: String
        let line: String
    }

    let cases: [Case]
}

/// The Bop page's share sheet and the Second share sheet both write it with `PassOn.header`.
@Test func theSongInOneLineIsAsTheRuleCasesSay() throws {
    let file = Answers.libs.appending(path: "bop/cases/song-line.json")
    let cases = try JSONDecoder().decode(SongLineCases.self, from: Data(contentsOf: file)).cases.filter { $0.builds.contains("ios") }
    #expect(cases.count >= 5)
    for rule in cases {
        #expect(PassOn.header(title: rule.title, artist: rule.artist) == rule.line)
    }
}

/// Each case is the saved new song with its `musicApps` and `cover` replaced, read as a paste's answer.
@Test func oneUnreadableLinkOrCoverCostsThatAloneAsTheRuleCasesSay() async throws {
    let file = Answers.libs.appending(path: "bop/cases/reading-a-bop.json")
    let read = try #require(try JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: Any])
    let ios = try #require(read["cases"] as? [[String: Any]]).filter { ($0["builds"] as? [String])?.contains("ios") == true }
    #expect(ios.count >= 15)
    let (status, body) = try Answers.answer("bop/answers/saved/v1/bops/new-song.json")
    for rule in ios {
        var answer = try #require(try JSONSerialization.jsonObject(with: body) as? [String: Any])
        var bop = try #require(answer["bop"] as? [String: Any])
        bop["musicApps"] = rule["musicApps"]
        bop["cover"] = rule["cover"]
        answer["bop"] = bop
        let paste = await Answers.api(status: status, body: try JSONSerialization.data(withJSONObject: answer)).makeBop(from: rickAstley.absoluteString)
        let said = "musicApps \(String(describing: rule["musicApps"])), cover \(String(describing: rule["cover"]))"
        switch paste {
        case .made(let made, _):
            #expect(rule["then"] as? String == "the bop", "\(said)")
            #expect(made.musicApps.map(\.id) == rule["reads"] as? [String], "\(said)")
            #expect(made.cover?.absoluteString == rule["coverRead"] as? String, "\(said)")
        case .refused(let refusal):
            #expect(refusal.code == rule["then"] as? String, "\(said)")
        }
    }
}
