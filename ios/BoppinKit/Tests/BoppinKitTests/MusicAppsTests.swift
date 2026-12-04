import BoppinKit
import Foundation
import Testing

@Test func theMusicAppsAreListedInTheWorkersOrderForTheCountry() async throws {
    let listed = try await Answers.api(answering: "catalog/answers/saved/v1/music-apps/FR.json").musicApps()
    let musicApps = try listed.get()
    #expect(musicApps.shown == 5)
    #expect(musicApps.musicApps.prefix(3).map(\.id) == ["spotify", "deezer", "youtube"])
    #expect(musicApps.musicApps[2] == MusicApp(id: "youtube", name: "YouTube Music"))
}

@Test func everySavedMusicAppsAnswerIsListed() async throws {
    let files = try Answers.files(in: "catalog/answers/saved/v1/music-apps")
    #expect(files.count >= 2)
    for file in files {
        let listed = try await Answers.api(answering: file).musicApps()
        #expect((try? listed.get())?.musicApps.count == 11, "\(file)")
    }
}

@Test func theMusicAppsAreAskedForWithBoppinsUserAgent() async throws {
    let (_, body) = try Answers.answer("catalog/answers/saved/v1/music-apps/DE.json")
    let api = BoppinAPI(base: BuildSettings.boppinDe) { request in
        #expect(request.httpMethod == "GET")
        #expect(request.url == URL(string: "https://boppin.de/api/v1/music-apps")!)
        #expect(request.value(forHTTPHeaderField: "User-Agent") == "boppin-ios")
        return (body, HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!)
    }
    #expect((try? await api.musicApps().get()) != nil)
}

@Test func aMusicAppANewerWorkerAddsIsListedAsItComes() async throws {
    let body = Data(#"{"shown":5,"musicApps":[{"id":"spotify","name":"Spotify"},{"id":"napster","name":"Napster","new":true}],"new":1}"#.utf8)
    let listed = try await Answers.api(status: 200, body: body).musicApps().get()
    #expect(listed.musicApps.map(\.id) == ["spotify", "napster"])
}

@Test func noConnectionIsRefusedAsNoConnection() async {
    let api = BoppinAPI(base: BuildSettings.boppinDe) { _ in throw URLError(.notConnectedToInternet) }
    #expect(await api.musicApps() == .failure(.noConnection))
}

@Test func anAnswerThatIsntBoppinsIsRefusedAsAMusicAppNotAnswering() async {
    let page = Data("<html>Just a moment…</html>".utf8)
    #expect(await Answers.api(status: 403, body: page, contentType: "text/html").musicApps() == .failure(.notBoppinsAnswer))
}

@Test func anEndedVersionIsRefusedByItsCode() async throws {
    let listed = try await Answers.api(answering: "paste/answers/by-hand/v1/app-too-old.json").musicApps()
    #expect(listed == .failure(Refusal(code: "appTooOld", canRetry: false)))
}
