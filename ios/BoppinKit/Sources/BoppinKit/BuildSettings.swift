import Foundation

/// Build settings, not launch arguments: a UI test's launch arguments reach the app but never the share entry.
public struct BuildSettings: Equatable, Sendable {
    public let apiBase: URL
    public let screensRun: Bool
    public let version: String

    public static let boppinDe = URL(string: "https://boppin.de")!

    public init(info: [String: Any]) {
        if let base = (info["BoppinAPIBase"] as? String).flatMap(URL.init(string:)),
            ["http", "https"].contains(base.scheme)
        {
            apiBase = base
        } else {
            apiBase = Self.boppinDe
        }
        screensRun = info["BoppinScreensRun"] as? String == "YES"
        version = "\(info["CFBundleShortVersionString"] as? String ?? "") (\(info["CFBundleVersion"] as? String ?? ""))"
    }

    /// On a simulator the link opens in Safari, so a Screens run opens the stand-in and never waits on the internet.
    public func musicAppLink(_ link: URL) -> URL {
        fromTheStandIn(link, at: Self.musicAppLinkPath)
    }

    /// The page of a music app's song, for Safari to open.
    public func songPage(_ link: URL) -> URL {
        fromTheStandIn(link, at: Self.songPagePath)
    }

    private func fromTheStandIn(_ link: URL, at path: String) -> URL {
        guard screensRun else { return link }
        return apiBase.appending(path: path).appending(queryItems: [
            URLQueryItem(name: Self.musicAppLinkItem, value: link.absoluteString)
        ])
    }

    /// Only a link an installed app takes leaves Safari, and of a simulator's apps Maps takes one.
    func musicAppLinkFromSafari(_ link: URL) -> URL {
        guard screensRun else { return link }
        return URL(string: "https://maps.apple.com/")!.appending(queryItems: [
            URLQueryItem(name: "q", value: link.absoluteString)
        ])
    }

    private static let musicAppLinkPath = "/music-app-link"
    /// The page tools/stand-in/ serves in the place of a music app's.
    private static let songPagePath = "/song-page"
    private static let musicAppLinkItem = "to"

    /// The other way round: a UI test shares a page from Safari, which only the stand-in can serve it.
    func asShared(_ text: String) -> String {
        guard screensRun, let address = URL(string: text), let base = address.host(), base == apiBase.host(),
            address.port == apiBase.port, [Self.musicAppLinkPath, Self.songPagePath].contains(address.path()),
            let items = URLComponents(url: address, resolvingAgainstBaseURL: false)?.queryItems,
            let link = items.first(where: { $0.name == Self.musicAppLinkItem })?.value
        else { return text }
        return link
    }

    public static let main = BuildSettings(info: Bundle.main.infoDictionary ?? [:])
}
