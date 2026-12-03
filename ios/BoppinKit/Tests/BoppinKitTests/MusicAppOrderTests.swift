import BoppinKit
import Foundation
import Testing

private struct OrderRuleCases: Decodable {
    struct Case: Decodable {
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

/// The cases where the Saved music app moves nothing: none saved, saved first already, or saved but not in the order.
/// Moving it to the front comes with the Saved music app (#110), which reads the rest.
@Test func theMusicAppsAreCutAtShownAsTheOrderRuleCasesSay() throws {
    let file = Answers.libs.appending(path: "catalog/cases/saved-music-app-first.json")
    let unmoved = try JSONDecoder().decode(OrderRuleCases.self, from: Data(contentsOf: file)).cases
        .filter { $0.shows + $0.moreApps == $0.workerOrder }
    #expect(unmoved.count >= 4)
    for rule in unmoved {
        let order = MusicAppOrder(rule.workerOrder.map(link), shown: rule.shown)
        #expect(order.shown.map(\.id) == rule.shows, "\(rule.workerOrder) cut at \(rule.shown)")
        #expect(order.more.map(\.id) == rule.moreApps, "\(rule.workerOrder) cut at \(rule.shown)")
    }
}

@Test func aMusicAppNoBoppinAppKnowsKeepsItsPlaceBeforeTheCut() async throws {
    let bop = try await Answers.bop("bop/answers/by-hand/v1/bops/unknown-music-app.json")
    let order = MusicAppOrder(bop)
    #expect(order.shown.map(\.id) == ["spotify", "napster", "youtube", "amazon", "apple"])
    #expect(order.more.map(\.id) == ["deezer", "tidal", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"])
}

@Test func aShownBeyondTheListShowsEveryMusicAppAndNoneBehindMoreApps() {
    let order = MusicAppOrder(["spotify", "deezer"].map(link), shown: 5)
    #expect(order.shown.map(\.id) == ["spotify", "deezer"])
    #expect(order.more.isEmpty)
}
