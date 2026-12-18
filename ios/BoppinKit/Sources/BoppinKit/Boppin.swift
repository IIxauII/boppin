import Foundation

public enum Boppin {
    public static let name = "boppin"
    public static let userAgent = "boppin-ios"
    public static let sourceCode = URL(string: "https://github.com/IIxauII/boppin")!
    public static let privacy = BuildSettings.boppinDe.appending(path: "privacy")
}
