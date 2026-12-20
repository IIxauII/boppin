import Foundation

extension URL {
    public func isOnLinkHost(of musicApp: String) -> Bool {
        guard scheme?.lowercased() == "https", let host = host()?.lowercased() else { return false }
        return (MusicAppLinkHosts.byMusicApp[musicApp] ?? []).contains {
            $0.hasPrefix("*.") ? host.hasSuffix($0.dropFirst()) : host == $0
        }
    }
}
