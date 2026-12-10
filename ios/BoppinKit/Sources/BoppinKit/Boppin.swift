import Foundation

public enum Boppin {
    public static let name = "boppin"
    /// The User-Agent the boppin app and its share entry send to the Worker's API, as #53 settles it.
    public static let userAgent = "boppin-ios"
    public static let sourceCode = URL(string: "https://github.com/IIxauII/boppin")!
    public static let privacy = BuildSettings.boppinDe.appending(path: "privacy")
}

// Throwaway for #212: an iOS-only change. Never merged.
