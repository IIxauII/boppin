import Foundation

public struct PassOn: Equatable, Sendable {
    /// Passed on with no text beside it, so a chat shows boppin's link preview.
    public let link: URL
    public let header: String

    public init(_ bop: Bop) {
        link = bop.shortLink
        header = Self.header(title: bop.title, artist: bop.artist)
    }

    public var clipboardText: String { link.absoluteString }

    public static func header(title: String, artist: String) -> String {
        artist.isEmpty ? title : "\(title) – \(artist)"
    }
}
