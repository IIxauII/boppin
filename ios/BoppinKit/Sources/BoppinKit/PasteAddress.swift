import Foundation

/// Any app or web page can open this address, so all it can do is one paste, and `text` is never logged.
public struct PasteAddress: Equatable, Sendable {
    public static let scheme = "boppin"
    private static let host = "paste"
    private static let item = "text"
    /// Anything else is percent-encoded, so a link's own `?`, `&`, `=` and `#` arrive whole.
    private static let keptAsIs = CharacterSet(
        charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")

    public let text: String

    public init?(text: String) {
        guard ShareCard.takes(text) else { return nil }
        self.text = text
    }

    public init?(_ url: URL) {
        guard url.scheme?.lowercased() == Self.scheme,
            let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
            components.host?.lowercased() == Self.host, components.path.isEmpty,
            components.user == nil, components.password == nil, components.port == nil, components.fragment == nil,
            let items = components.queryItems, items.count == 1, items[0].name == Self.item,
            let text = items[0].value, ShareCard.takes(text)
        else { return nil }
        self.text = text
    }

    public var url: URL {
        let encoded = text.addingPercentEncoding(withAllowedCharacters: Self.keptAsIs) ?? ""
        return URL(string: "\(Self.scheme)://\(Self.host)?\(Self.item)=\(encoded)")!
    }
}
