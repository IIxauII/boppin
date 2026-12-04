import BoppinKit
import Foundation
import Testing

/// A device's own defaults, as the boppin app's, but apart from every other test's.
private func freshDefaults() -> UserDefaults {
    let suite = "boppin-tests-\(UUID().uuidString)"
    let defaults = UserDefaults(suiteName: suite)!
    defaults.removePersistentDomain(forName: suite)
    return defaults
}

@MainActor @Test func aNewPersonHasNoSavedMusicApp() {
    #expect(SavedMusicApp(defaults: freshDefaults()).id == nil)
}

@MainActor @Test func theSavedMusicAppSurvivesARestart() {
    let defaults = freshDefaults()
    SavedMusicApp(defaults: defaults).save("deezer")
    #expect(SavedMusicApp(defaults: defaults).id == "deezer")
}

@MainActor @Test func theSavedMusicAppCanBeChanged() {
    let defaults = freshDefaults()
    let saved = SavedMusicApp(defaults: defaults)
    saved.save("deezer")
    saved.save("tidal")
    #expect(saved.id == "tidal")
    #expect(SavedMusicApp(defaults: defaults).id == "tidal")
}

@MainActor @Test func aClearedSavedMusicAppStaysClearedAfterARestart() {
    let defaults = freshDefaults()
    let saved = SavedMusicApp(defaults: defaults)
    saved.save("deezer")
    saved.clear()
    #expect(saved.id == nil)
    #expect(SavedMusicApp(defaults: defaults).id == nil)
}

/// The boppin app keeps its Saved music app in its standard defaults: whatever the requests carry, it is not there.
@MainActor @Test func theSavedMusicAppIsNeverSentToTheWorker() async throws {
    let saved = SavedMusicApp()
    let before = saved.id
    defer {
        if let before { saved.save(before) } else { saved.clear() }
    }
    // Named by no saved answer and no pasted link below, so finding it in a request can only be the Saved music app.
    saved.save("audiomack")

    let sent = Sent()
    let (_, body) = try Answers.answer("bop/answers/saved/v1/bops/new-song.json")
    let api = BoppinAPI(base: BuildSettings.boppinDe) { request in
        await sent.add(request)
        return (body, HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!)
    }
    _ = await api.makeBop(from: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")
    _ = await api.musicApps()

    let requests = await sent.requests
    #expect(requests.count == 2)
    for request in requests {
        let everything = [
            request.url?.absoluteString ?? "",
            (request.allHTTPHeaderFields ?? [:]).map { "\($0.key): \($0.value)" }.joined(separator: "\n"),
            request.httpBody.map { String(decoding: $0, as: UTF8.self) } ?? "",
        ].joined(separator: "\n")
        #expect(!everything.lowercased().contains("audiomack"), "\(request.httpMethod ?? "") \(request.url?.path() ?? "")")
    }
}

private actor Sent {
    var requests: [URLRequest] = []

    func add(_ request: URLRequest) {
        requests.append(request)
    }
}
