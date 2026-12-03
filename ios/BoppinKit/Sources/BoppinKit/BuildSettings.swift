import Foundation

/// What a build tells the boppin app and its share entry through their `Info.plist`, from the build
/// settings `BOPPIN_API_BASE` and `BOPPIN_STILL_RECORD` (`Config/Base.xcconfig`). A build setting, not
/// a launch argument, because a UI test's launch arguments reach the app but never the share entry.
public struct BuildSettings: Equatable, Sendable {
    /// Where the Worker's API is: boppin.de, or the stand-in server in a Screens run.
    public let apiBase: URL
    /// Whether the record stands still and the Paste box's cursor is hidden, so a Screens run's pictures
    /// compare.
    public let stillRecord: Bool

    public static let boppinDe = URL(string: "https://boppin.de")!

    public init(info: [String: Any]) {
        if let base = (info["BoppinAPIBase"] as? String).flatMap(URL.init(string:)), ["http", "https"].contains(base.scheme) {
            apiBase = base
        } else {
            apiBase = Self.boppinDe
        }
        stillRecord = info["BoppinStillRecord"] as? String == "YES"
    }

    public static let main = BuildSettings(info: Bundle.main.infoDictionary ?? [:])
}
