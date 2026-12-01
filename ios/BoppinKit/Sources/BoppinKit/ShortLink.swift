import Foundation

public struct ShortLink: Sendable {
    public let id: String
    public init(id: String) { self.id = id }
    public var url: URL { URL(string: "https://boppin.de/s/\(id)")! }
}
