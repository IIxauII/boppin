import BoppinKit
import Foundation
import Testing

private func suggestions(answering path: String) async throws -> SuggestionsOutcome {
    try await Answers.api(answering: "paste/answers/saved/v1/suggestions/\(path)").suggestions(for: "blinding lights")
}

@Test func wordsGetUpToFiveSongsWithWhatTheirRowsShowAndTheLinkAPickPastes() async throws {
    guard case .songs(let songs) = try await suggestions(answering: "words.json") else {
        Issue.record("no songs")
        return
    }
    #expect(songs.count == 5)
    #expect(
        songs.first
            == Suggestion(
                link: "https://www.deezer.com/track/908604612",
                title: "Blinding Lights",
                artist: "The Weeknd",
                album: nil,
                cover: URL(
                    string:
                        "https://cdn-images.dzcdn.net/images/cover/fd00ebd6d30d7253f813dba3bb1c66a9/250x250-000000-80-0-0.jpg"
                )!
            ))
    #expect(songs.map(\.artist) == ["The Weeknd", "Emily Dawn", "Tebey", "Victoria Voss", "Loi"])
}

@Test func wordsNoSongIsFoundForGetNone() async throws {
    #expect(try await suggestions(answering: "none-found.json") == .songs([]))
}

@Test func textTheWorkerReadsAsALinkOrAnIsrcGetsItsRowInsteadOfSongs() async throws {
    #expect(try await suggestions(answering: "link.json") == .link)
    #expect(try await suggestions(answering: "isrc.json") == .isrc)
}

@Test func tooFewLettersAreRefusedWithHowManyASongSearchNeeds() async throws {
    #expect(
        try await suggestions(answering: "too-few-letters.json")
            == .refused(Refusal(code: "songSearchShort", values: ["letters": "3"], canRetry: false)))
}

@Test func theVisitorLimitAndASongSearchThatsDownAreRefusals() async throws {
    #expect(
        try await suggestions(answering: "visitor-limit.json")
            == .refused(Refusal(code: "songSearchLimit", canRetry: true)))
    #expect(
        try await suggestions(answering: "song-search-down.json")
            == .refused(Refusal(code: "songSearchDown", canRetry: true)))
}

@Test func noAnswerAtAllIsNoConnection() async {
    let api = BoppinAPI(base: BuildSettings.boppinDe) { _ in throw URLError(.notConnectedToInternet) }
    #expect(await api.suggestions(for: "blinding lights") == .refused(.noConnection))
}

@Test func anAnswerThatIsntBoppinsJSONIsAMusicAppNotAnswering() async {
    let api = Answers.api(status: 403, body: Data("<html>Just a moment...</html>".utf8), contentType: "text/html")
    #expect(await api.suggestions(for: "blinding lights") == .refused(.notBoppinsAnswer))
}

private actor Sent {
    var requests: [URLRequest] = []
    func add(_ request: URLRequest) { requests.append(request) }
}

@Test func theWordsGoToTheWorkerInTheBodyFromTheBoppinApp() async throws {
    let sent = Sent()
    let (status, body) = try Answers.answer("paste/answers/saved/v1/suggestions/words.json")
    let api = BoppinAPI(base: URL(string: "http://127.0.0.1:8787")!) { request in
        await sent.add(request)
        return (body, HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!)
    }
    _ = await api.suggestions(for: "blinding lights")

    let request = try #require(await sent.requests.first)
    #expect(request.httpMethod == "POST")
    #expect(request.url == URL(string: "http://127.0.0.1:8787/api/v1/suggestions")!)
    #expect(request.value(forHTTPHeaderField: "User-Agent") == "boppin-ios")
    let sentBody = try JSONSerialization.jsonObject(with: try #require(request.httpBody)) as? [String: String]
    #expect(sentBody == ["text": "blinding lights"])
}

private struct SuggestionsReadingCase: Decodable {
    let has: String
    let then: String
    let reads: [Song]?

    struct Song: Decodable {
        let title: String
        let artist: String
        let album: String?
        let cover: String?
        let link: String
    }

    var outcome: SuggestionsOutcome {
        switch then {
        case "songs":
            .songs(
                (reads ?? []).map { song in
                    Suggestion(
                        link: song.link, title: song.title, artist: song.artist, album: song.album,
                        cover: song.cover.flatMap(URL.init(string:)))
                })
        case "link": .link
        case "isrc": .isrc
        default: .refused(Refusal(code: then, canRetry: true))
        }
    }
}

@Test func aSongSearchsAnswerIsReadWholeOrNotAtAllAsTheRuleCasesSay() async throws {
    let cases: [(api: BoppinAPI, rule: SuggestionsReadingCase)] = try Answers.readingCases(
        "paste/cases/reading-suggestions.json")
    #expect(cases.count >= 20)
    for (api, rule) in cases {
        #expect((rule.then == "songs") == (rule.reads != nil), "\(rule.has)")
        #expect(await api.suggestions(for: "blinding lights") == rule.outcome, "\(rule.has)")
    }
}
