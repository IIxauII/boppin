import Foundation

extension URL {
    // Read as written: iOS's own parser finds a music app's host in some malformed addresses where the Catalog finds none.
    public func isOnLinkHost(of musicAppID: String) -> Bool {
        let address = #/https://([a-z0-9.-]+)(?::[0-9]{1,5})?(?:[/?#]|$)/#.ignoresCase()
        guard let host = absoluteString.prefixMatch(of: address)?.1.lowercased() else { return false }
        return (MusicAppLinkHosts.byMusicApp[musicAppID] ?? []).contains {
            $0.hasPrefix("*.") ? host.hasSuffix($0.dropFirst()) : host == $0
        }
    }
}
