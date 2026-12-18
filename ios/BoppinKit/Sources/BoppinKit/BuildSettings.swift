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
        guard screensRun else { return link }
        return apiBase.appending(path: "music-app-link").appending(queryItems: [
            URLQueryItem(name: "to", value: link.absoluteString)
        ])
    }

    public static let main = BuildSettings(info: Bundle.main.infoDictionary ?? [:])
}
