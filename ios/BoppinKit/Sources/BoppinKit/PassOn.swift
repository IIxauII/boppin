import Foundation

/// What Copy and Share on a Bop page pass on: the short link alone, so a chat shows boppin's link preview.
public struct PassOn: Equatable, Sendable {
    /// What Share hands the system share sheet, with nothing beside it.
    public let link: URL

    public init(_ bop: Bop) {
        link = bop.shortLink
    }

    /// What Copy puts on the clipboard.
    public var clipboardText: String { link.absoluteString }
}
