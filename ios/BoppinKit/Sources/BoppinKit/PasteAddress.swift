import Foundation

/// The one address the boppin app takes on a scheme of its own, `boppin://paste?text=<what was shared>`: Open in boppin
/// writes it, and the boppin app reads it and takes `text` as pasted. Anything else on the scheme is no address, and
/// the boppin app opens as it would by itself. What it lets another app or a web page do is one paste. `text` is
/// never logged.
public struct PasteAddress: Equatable, Sendable {
    public static let scheme = "boppin"
    private static let host = "paste"
    private static let item = "text"
    /// The Worker refuses a longer paste as too long (`../libs/paste/src/parse-url.ts`), counting as JavaScript does.
    public static let longestText = 2048
    /// Every other character is percent-encoded, so a link's own `?`, `&`, `=` and `#` arrive whole.
    private static let keptAsIs = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")

    public let text: String

    /// Nil for an empty text or one over `longestText`: the boppin app discards an address that carries either.
    public init?(text: String) {
        guard Self.takes(text) else { return nil }
        self.text = text
    }

    /// Nil for any other scheme, host, path, query or fragment.
    public init?(_ url: URL) {
        guard url.scheme?.lowercased() == Self.scheme,
              let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
              components.host?.lowercased() == Self.host, components.path.isEmpty,
              components.user == nil, components.password == nil, components.port == nil, components.fragment == nil,
              let items = components.queryItems, items.count == 1, items[0].name == Self.item,
              let text = items[0].value, Self.takes(text)
        else { return nil }
        self.text = text
    }

    public var url: URL {
        let encoded = text.addingPercentEncoding(withAllowedCharacters: Self.keptAsIs) ?? ""
        return URL(string: "\(Self.scheme)://\(Self.host)?\(Self.item)=\(encoded)")!
    }

    private static func takes(_ text: String) -> Bool {
        !text.isEmpty && text.utf16.count <= longestText
    }
}
