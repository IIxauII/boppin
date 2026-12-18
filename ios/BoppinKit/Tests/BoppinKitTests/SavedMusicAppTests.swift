import BoppinKit
import Foundation
import Testing

/// A device's own defaults, as the boppin app's, but apart from every other test's.
func freshDefaults() -> UserDefaults {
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

private struct ListedCase: Decodable {
    let savedMusicApp: String?
    let remembered: [String]?
    let list: [String]?
    let counts: String?
}

private func musicApps(_ ids: [String]) -> MusicApps {
    MusicApps(shown: 5, musicApps: ids.map { MusicApp(id: $0, name: $0) })
}

/// Settings, Auto-open, Next time? and the Bop page all read the Saved music app's `id`, which is the one that counts. A
/// launch is a new `SavedMusicApp` over the same defaults, as the boppin app makes it before it opens any link.
@MainActor @Test func aSavedMusicAppCountsWhileTheWorkersListHoldsItAsTheRuleCasesSay() async throws {
    let cases: [ListedCase] = try Answers.ruleCases("catalog/cases/saved-music-app-listed.json")
    #expect(cases.count >= 13)
    for rule in cases {
        let defaults = freshDefaults()
        let earlier = SavedMusicApp(defaults: defaults)
        if let id = rule.savedMusicApp { earlier.save(MusicApp(id: id, name: id)) }
        if let remembered = rule.remembered {
            let read = Result<MusicApps, Refusal>.success(musicApps(remembered))
            await MusicAppsList(read: { read }).load(telling: earlier)
        }
        let said =
            "\(rule.savedMusicApp ?? "none") saved, \(String(describing: rule.remembered)) remembered, \(String(describing: rule.list)) read"

        let saved = SavedMusicApp(defaults: defaults)
        if rule.list == nil { #expect(saved.id == rule.counts, "\(said), before the read fails") }
        let answer: Result<MusicApps, Refusal> =
            if let list = rule.list { .success(musicApps(list)) } else { .failure(.noConnection) }
        await MusicAppsList(read: { answer }).load(telling: saved)

        #expect(saved.id == rule.counts, "\(said)")
        #expect(saved.musicApp?.id == rule.counts, "\(said)")
        #expect(SavedMusicApp(defaults: defaults).id == rule.counts, "\(said), at the next launch")
    }
}

@MainActor @Test func aSavedMusicAppTheListNoLongerHoldsStaysStoredAndCountsAgainOnceItIsListed() {
    let defaults = freshDefaults()
    let saved = SavedMusicApp(defaults: defaults)
    saved.save(deezer)
    saved.listed(MusicApps(shown: 5, musicApps: [tidal]))
    #expect(saved.id == nil)
    #expect(saved.name == nil)
    let restarted = SavedMusicApp(defaults: defaults)
    restarted.listed(MusicApps(shown: 5, musicApps: [tidal, deezer]))
    #expect(restarted.musicApp == deezer)
}

/// The Worker added Tidal after the boppin app last read its list, and a Bop page shows it.
@MainActor @Test func aMusicAppSavedFromABopPageCountsThoughTheRememberedListIsOlder() {
    let defaults = freshDefaults()
    SavedMusicApp(defaults: defaults).listed(MusicApps(shown: 5, musicApps: [deezer]))
    let saved = SavedMusicApp(defaults: defaults)
    let firstOpen = FirstOpen(saved: saved, defaults: defaults)
    firstOpen.opened(tidal)
    firstOpen.wentAway()
    firstOpen.cameBack()
    firstOpen.answer(yes: true)
    #expect(saved.musicApp == tidal)
    #expect(SavedMusicApp(defaults: defaults).musicApp == tidal)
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
        #expect(
            !everything.lowercased().contains("audiomack"), "\(request.httpMethod ?? "") \(request.url?.path() ?? "")")
    }
}

private actor Sent {
    var requests: [URLRequest] = []

    func add(_ request: URLRequest) {
        requests.append(request)
    }
}
