import Foundation

/// What Copy and Share on a Bop page pass on: the short link alone, so a chat shows boppin's link preview.
public struct PassOn: Equatable, Sendable {
    /// What Share hands the system share sheet, with nothing beside it.
    public let link: URL
    /// The share sheet's header, over the link's host, shown at once rather than fetched from boppin.de's page.
    public let header: String

    public init(_ bop: Bop) {
        link = bop.shortLink
        header = Self.header(title: bop.title, artist: bop.artist)
    }

    /// What Copy puts on the clipboard.
    public var clipboardText: String { link.absoluteString }

    /// A share sheet's header naming the song, the Bop page's and the Second share sheet's alike. The system cuts a
    /// long one off.
    static func header(title: String, artist: String) -> String {
        "\(title) · \(artist)"
    }
}
