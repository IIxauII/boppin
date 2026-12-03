import BoppinKit
import Foundation
import Testing

@Test func aBuildWithoutTheSettingsTalksToBoppinDeWithTheRecordTurning() {
    let settings = BuildSettings(info: [:])
    #expect(settings.apiBase == URL(string: "https://boppin.de")!)
    #expect(settings.stillRecord == false)
}

@Test func aScreensBuildTalksToTheStandInWithTheRecordStill() {
    let settings = BuildSettings(info: ["BoppinAPIBase": "http://127.0.0.1:8787", "BoppinStillRecord": "YES"])
    #expect(settings.apiBase == URL(string: "http://127.0.0.1:8787")!)
    #expect(settings.stillRecord == true)
}

@Test func anEmptyOrUnreadableAddressFallsBackToBoppinDe() {
    #expect(BuildSettings(info: ["BoppinAPIBase": ""]).apiBase == URL(string: "https://boppin.de")!)
    #expect(BuildSettings(info: ["BoppinAPIBase": "not a link"]).apiBase == URL(string: "https://boppin.de")!)
}
