import BoppinKit
import Foundation
import Testing

private struct OrderRuleCases: Decodable {
    struct Case: Decodable {
        let builds: [String]
        let savedMusicApp: String?
        let workerOrder: [String]
        let shown: Int
        let shows: [String]
        let moreApps: [String]
    }

    let cases: [Case]
}

private func link(_ id: String) -> MusicAppLink {
    MusicAppLink(id: id, name: id, url: URL(string: "https://example.com/\(id)")!, real: true)
}

@Test func theSavedMusicAppGoesFirstThenTheMusicAppsAreCutAtShownAsTheOrderRuleCasesSay() throws {
    let file = Answers.libs.appending(path: "catalog/cases/saved-music-app-first.json")
    let rules = try JSONDecoder().decode(OrderRuleCases.self, from: Data(contentsOf: file)).cases.filter { $0.builds.contains("ios") }
    #expect(rules.count >= 11)
    for rule in rules {
        let order = MusicAppOrder(rule.workerOrder.map(link), shown: rule.shown, saved: rule.savedMusicApp)
        let said = "\(rule.savedMusicApp ?? "none") saved, \(rule.workerOrder) cut at \(rule.shown)"
        #expect(order.shown.map(\.id) == rule.shows, "\(said)")
        #expect(order.more.map(\.id) == rule.moreApps, "\(said)")
    }
}

@Test func aMusicAppNoBoppinAppKnowsKeepsItsPlaceBeforeTheCut() async throws {
    let bop = try await Answers.bop("bop/answers/by-hand/v1/bops/unknown-music-app.json")
    let order = MusicAppOrder(bop, saved: nil)
    #expect(order.shown.map(\.id) == ["spotify", "napster", "youtube", "amazon", "apple"])
    #expect(order.more.map(\.id) == ["deezer", "tidal", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"])
}

@Test func aShownBeyondTheListShowsEveryMusicAppAndNoneBehindMoreApps() {
    let order = MusicAppOrder(["spotify", "deezer"].map(link), shown: 5, saved: nil)
    #expect(order.shown.map(\.id) == ["spotify", "deezer"])
    #expect(order.more.isEmpty)
}

@Test func theSavedMusicAppMovesToTheFrontOfABopsMusicApps() async throws {
    let bop = try await Answers.bop("bop/answers/saved/v1/bops/new-song.json")
    let order = MusicAppOrder(bop, saved: "tidal")
    #expect(order.shown.map(\.id) == ["tidal", "spotify", "youtube", "amazon", "apple"])
    #expect(order.more.first?.id == "deezer")
}
