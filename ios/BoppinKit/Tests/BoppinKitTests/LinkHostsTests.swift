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

@Test(arguments: [
    ("https://open.spotify.com:8443/track/4uLU6hMCjMI75M1A2tKUQC", "spotify"),
    ("https://open.spotify.com:443/track/4uLU6hMCjMI75M1A2tKUQC", "spotify"),
    ("https://.bandcamp.com/track/a-song", "bandcamp"),
    ("https://.a.bandcamp.com/track/a-song", "bandcamp"),
    ("https://a..bandcamp.com/track/a-song", "bandcamp"),
])
func customPortsAndMalformedWildcardHostsAreRejected(link: String, musicApp: String) throws {
    let url = try #require(URL(string: link))
    #expect(!url.isOnLinkHost(of: musicApp))
}
