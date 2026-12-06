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

@Test func anEmptyOrUnreadableAddressFallsBackToBoppinDe() {
    #expect(BuildSettings(info: ["BoppinAPIBase": ""]).apiBase == URL(string: "https://boppin.de")!)
    #expect(BuildSettings(info: ["BoppinAPIBase": "not a link"]).apiBase == URL(string: "https://boppin.de")!)
}

@Test func theVersionSettingsShowsIsTheReleasesVersionThenItsBuild() {
    #expect(BuildSettings(info: ["CFBundleShortVersionString": "1.4.0", "CFBundleVersion": "52"]).version == "1.4.0 (52)")
}
