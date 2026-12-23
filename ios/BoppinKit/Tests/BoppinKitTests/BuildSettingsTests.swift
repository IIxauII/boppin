import BoppinKit
import Foundation
import Testing

@Test func aBuildWithoutTheSettingsTalksToBoppinDeWithTheRecordTurning() {
    let settings = BuildSettings(info: [:])
    #expect(settings.apiBase == URL(string: "https://boppin.de")!)
    #expect(settings.screensRun == false)
}

@Test func aScreensBuildTalksToTheStandInWithTheRecordStill() {
    let settings = BuildSettings(info: ["BoppinAPIBase": "http://127.0.0.1:8787", "BoppinScreensRun": "YES"])
    #expect(settings.apiBase == URL(string: "http://127.0.0.1:8787")!)
    #expect(settings.screensRun == true)
}

@Test func aMusicAppsLinkGoesToTheMusicApp() {
    let deezer = URL(string: "https://www.deezer.com/track/3135556")!
    #expect(BuildSettings(info: [:]).musicAppLink(deezer) == deezer)
}

@Test func aScreensBuildSendsAMusicAppsLinkToTheStandInNamingIt() {
    let settings = BuildSettings(info: ["BoppinAPIBase": "http://localhost:8787", "BoppinScreensRun": "YES"])
    let sent = settings.musicAppLink(URL(string: "https://www.deezer.com/track/3135556")!)
    #expect(sent == URL(string: "http://localhost:8787/music-app-link?to=https://www.deezer.com/track/3135556")!)
}

@Test func aMusicAppsSongPageIsItsOwnAndInAScreensBuildTheStandInsPageForIt() {
    let song = URL(string: "https://c418.bandcamp.com/track/sweden")!
    #expect(BuildSettings(info: [:]).songPage(song) == song)
    let settings = BuildSettings(info: ["BoppinAPIBase": "http://localhost:8787", "BoppinScreensRun": "YES"])
    #expect(
        settings.songPage(song)
            == URL(string: "http://localhost:8787/song-page?to=https://c418.bandcamp.com/track/sweden")!)
}

@Test func anEmptyOrUnreadableAddressFallsBackToBoppinDe() {
    #expect(BuildSettings(info: ["BoppinAPIBase": ""]).apiBase == URL(string: "https://boppin.de")!)
    #expect(BuildSettings(info: ["BoppinAPIBase": "not a link"]).apiBase == URL(string: "https://boppin.de")!)
}

private struct VersionCase: Decodable {
    let version: String
    let build: Int
    let shows: String
}

@Test func theVersionSettingsShowsIsAsTheRuleCasesSay() throws {
    let cases: [VersionCase] = try Answers.ruleCases("catalog/cases/version.json")
    #expect(cases.count >= 2)
    for rule in cases {
        #expect(
            BuildSettings(info: ["CFBundleShortVersionString": rule.version, "CFBundleVersion": "\(rule.build)"])
                .version == rule.shows)
    }
}
