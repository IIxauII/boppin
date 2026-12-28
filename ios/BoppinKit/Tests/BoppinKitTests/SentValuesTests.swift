import Foundation
import Testing

@testable import BoppinKit

@Test(arguments: [
    "javascript://host/%0aalert(1)",
    "tel://123456",
    "file://localhost/etc/passwd",
    "boppin://paste?text=hi",
    "http://example.com/track/1",
    "https://",
    "https:///track/1",
    "https://open.spotify.com:443/track/1",
    "https://open.spotify.com:8443/track/1",
    "https://evil@open.spotify.com/track/1",
    "https://@open.spotify.com/track/1",
    "https://u:p@open.spotify.com/track/1",
    "https://evil.example\\@open.spotify.com/track/1",
    "",
    "hello",
])
func aSentAddressRejectsNonHttpsOrHostlessURLs(address: String) {
    #expect(throws: URLError.self) { _ = try URL(sent: address) }
    if let url = URL(string: address) {
        #expect(!url.isHTTPS)
    }
}

@Test(arguments: [
    "https://open.spotify.com/track/123",
    "HTTPS://open.spotify.com/track/123",
])
func aSentAddressAcceptsHttpsURLsWithAHost(address: String) throws {
    let url = try URL(sent: address)
    #expect(url.absoluteString == address)
    #expect(url.isHTTPS)
}
