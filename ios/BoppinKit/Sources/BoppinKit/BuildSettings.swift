import Foundation

/// What a build tells the boppin app and its share entry through their `Info.plist`, from the build
/// settings `BOPPIN_API_BASE` and `BOPPIN_SCREENS_RUN` (`Config/Base.xcconfig`). A build setting, not
/// a launch argument, because a UI test's launch arguments reach the app but never the share entry.
public struct BuildSettings: Equatable, Sendable {
    /// Where the Worker's API is: boppin.de, or the stand-in server in a Screens run.
    public let apiBase: URL
    /// Whether the build is for a Screens run: whatever moves on its own holds still (the record turning
    /// and sliding in, the Paste box's blinking cursor), so its pictures compare.
    public let screensRun: Bool
    /// The release's version and its build, as Settings shows them: `1.4.0 (52)`.
    public let version: String

    public static let boppinDe = URL(string: "https://boppin.de")!

    public init(info: [String: Any]) {
        if let base = (info["BoppinAPIBase"] as? String).flatMap(URL.init(string:)), ["http", "https"].contains(base.scheme) {
            apiBase = base
        } else {
            apiBase = Self.boppinDe
        }
        screensRun = info["BoppinScreensRun"] as? String == "YES"
        version = "\(info["CFBundleShortVersionString"] as? String ?? "") (\(info["CFBundleVersion"] as? String ?? ""))"
    }

    public static let main = BuildSettings(info: Bundle.main.infoDictionary ?? [:])
}
