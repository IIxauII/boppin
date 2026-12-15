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

private let deezer = MusicApp(id: "deezer", name: "Deezer")
private let tidal = MusicApp(id: "tidal", name: "Tidal")

@MainActor @Test func aNewInstallHasNoSavedMusicApp() {
    let saved = SavedMusicApp(defaults: freshDefaults())
    #expect(saved.id == nil)
    #expect(saved.name == nil)
    #expect(saved.musicApp == nil)
}

@MainActor @Test func theSavedMusicAppIsTheMusicAppSaved() {
    let saved = SavedMusicApp(defaults: freshDefaults())
    saved.save(deezer)
    #expect(saved.musicApp == deezer)
}

@MainActor @Test func theSavedMusicAppSurvivesARestart() {
    let defaults = freshDefaults()
    SavedMusicApp(defaults: defaults).save(deezer)
    let restarted = SavedMusicApp(defaults: defaults)
    #expect(restarted.id == "deezer")
    #expect(restarted.name == "Deezer")
}

@MainActor @Test func theSavedMusicAppCanBeChanged() {
    let defaults = freshDefaults()
    let saved = SavedMusicApp(defaults: defaults)
    saved.save(deezer)
    saved.save(tidal)
    #expect(saved.id == "tidal")
    #expect(SavedMusicApp(defaults: defaults).name == "Tidal")
}

@MainActor @Test func aClearedSavedMusicAppStaysClearedAfterARestart() {
    let defaults = freshDefaults()
    let saved = SavedMusicApp(defaults: defaults)
    saved.save(deezer)
    saved.clear()
    #expect(saved.id == nil)
    let restarted = SavedMusicApp(defaults: defaults)
    #expect(restarted.id == nil)
    #expect(restarted.name == nil)
}

private struct ListedCases: Decodable {
    struct Case: Decodable {
        let builds: [String]
        let savedMusicApp: String?
        let list: [String]?
        let counts: String?
    }

    let cases: [Case]
}

/// Settings, Auto-open and Next time? all read the Saved music app's `id`, which is the one that counts.
@MainActor @Test func aSavedMusicAppCountsWhileTheWorkersListHoldsItAsTheRuleCasesSay() throws {
    let file = Answers.libs.appending(path: "catalog/cases/saved-music-app-listed.json")
    let cases = try JSONDecoder().decode(ListedCases.self, from: Data(contentsOf: file)).cases.filter { $0.builds.contains("ios") }
    #expect(cases.count >= 7)
    for rule in cases {
        let saved = SavedMusicApp(defaults: freshDefaults())
        if let id = rule.savedMusicApp { saved.save(MusicApp(id: id, name: id)) }
        if let list = rule.list {
            saved.listed(MusicApps(shown: 5, musicApps: list.map { MusicApp(id: $0, name: $0) }))
        }
        let said = "\(rule.savedMusicApp ?? "none") saved, listed \(String(describing: rule.list))"
        #expect(SavedMusicApp.counts(rule.savedMusicApp, list: rule.list) == rule.counts, "\(said)")
        #expect(saved.id == rule.counts, "\(said)")
        #expect(saved.musicApp?.id == rule.counts, "\(said)")
    }
}

@MainActor @Test func aSavedMusicAppTheListNoLongerHoldsStaysStoredAndCountsAgainOnceItIsListed() {
    let defaults = freshDefaults()
    let saved = SavedMusicApp(defaults: defaults)
    saved.save(deezer)
    saved.listed(MusicApps(shown: 5, musicApps: [tidal]))
    #expect(saved.id == nil)
    #expect(saved.name == nil)
    #expect(SavedMusicApp(defaults: defaults).id == "deezer")
    saved.listed(MusicApps(shown: 5, musicApps: [tidal, deezer]))
    #expect(saved.musicApp == deezer)
}

/// The boppin app keeps its Saved music app in its standard defaults: whatever the requests carry, it is not there.
@MainActor @Test func theSavedMusicAppIsNeverSentToTheWorker() async throws {
    let saved = SavedMusicApp()
    let before = saved.id.map { MusicApp(id: $0, name: saved.name ?? $0) }
    defer {
        if let before { saved.save(before) } else { saved.clear() }
    }
    // Named by no saved answer and no pasted link below, so finding it in a request can only be the Saved music app.
    saved.save(MusicApp(id: "audiomack", name: "Audiomack"))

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
