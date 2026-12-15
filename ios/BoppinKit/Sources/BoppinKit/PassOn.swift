import Foundation

/// What Copy and Share on a Bop page pass on: the short link alone, so a chat shows boppin's link preview.
public struct PassOn: Equatable, Sendable {
    /// What Share hands the system share sheet, with nothing beside it.
    public let link: URL
    /// The share sheet's header.
    public let header: String

    public init(_ bop: Bop) {
        link = bop.shortLink
        header = Self.header(title: bop.title, artist: bop.artist)
    }

    /// What Copy puts on the clipboard.
    public var clipboardText: String { link.absoluteString }

    /// The song in one line (`../libs/bop/cases/song-line.json`): a share sheet's header, the Bop page's and the
    /// Second share sheet's alike. The system cuts a long one off.
    public static func header(title: String, artist: String) -> String {
        artist.isEmpty ? title : "\(title) – \(artist)"
    }
}
