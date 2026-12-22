import Foundation

/// Read strictly: any app or web page can open an address on the scheme `boppin`.
struct SchemeAddress {
    static let scheme = "boppin"

    let host: String
    private let items: [URLQueryItem]?

    init?(_ url: URL) {
        guard url.scheme?.lowercased() == Self.scheme,
            let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
            let host = components.host?.lowercased(), components.path.isEmpty,
            components.user == nil, components.password == nil, components.port == nil, components.fragment == nil
        else { return nil }
        self.host = host
        items = components.queryItems
    }

    var isBare: Bool { items == nil }

    func only(_ item: String) -> String? {
        guard let items, items.count == 1, items[0].name == item else { return nil }
        return items[0].value
    }
}

/// All it can do is one paste, and `text` is never logged.
public struct PasteAddress: Equatable, Sendable {
    public static let scheme = SchemeAddress.scheme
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
        guard let address = SchemeAddress(url), address.host == Self.host, let text = address.only(Self.item) else {
            return nil
        }
        self.init(text: text)
    }

    public var url: URL {
        let encoded = text.addingPercentEncoding(withAllowedCharacters: Self.keptAsIs) ?? ""
        return URL(string: "\(Self.scheme)://\(Self.host)?\(Self.item)=\(encoded)")!
    }
}
