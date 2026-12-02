import Foundation

public enum Boppin {
    public static let name = "boppin"
    public static let site = URL(string: "https://boppin.de")!
    /// What the app and the Share entry send to the Worker's API, so its logs tell them from a browser.
    public static let userAgent = "boppin-ios"
}
