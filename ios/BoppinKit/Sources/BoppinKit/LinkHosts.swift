import Foundation

extension URL {
    // Read as written: iOS's own parser finds a music app's host in some malformed addresses where the Catalog finds none.
    public func isOnLinkHost(of musicAppID: String) -> Bool {
        let address = #/https://([a-z0-9.-]+)(?:[/?#]|$)/#.ignoresCase()
        guard let host = absoluteString.prefixMatch(of: address)?.1.lowercased() else { return false }
        return (MusicAppLinkHosts.byMusicApp[musicAppID] ?? []).contains {
            guard $0.hasPrefix("*.") else { return host == $0 }
            let suffix = $0.dropFirst()
            return host.count > suffix.count && host.hasSuffix(suffix) && !host.hasPrefix(".") && !host.contains("..")
        }
    }
}
