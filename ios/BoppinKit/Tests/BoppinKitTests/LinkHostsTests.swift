import BoppinKit
import Foundation
import Testing

private struct LinkHostCase: Decodable {
    let link: String
    let musicApp: String
    let onItsHosts: Bool
}

@Test func aLinkIsOnAMusicAppsLinkHostsAsTheRuleCasesSay() throws {
    let cases: [LinkHostCase] = try Answers.ruleCases("catalog/cases/link-hosts.json")
    #expect(cases.count > 20)
    for rule in cases {
        let link = try #require(URL(string: rule.link))
        #expect(link.isOnLinkHost(of: rule.musicApp) == rule.onItsHosts, "\(rule.link) on \(rule.musicApp)'s")
    }
}
