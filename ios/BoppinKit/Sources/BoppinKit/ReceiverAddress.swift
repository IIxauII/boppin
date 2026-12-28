import Foundation

/// Neither carries a link and neither ever Auto-opens, so another app or a web page gets no more by one than by a paste.
public enum ReceiverAddress: Equatable, Sendable {
    case musicAppPicker
    case bopPage(id: String)

    private static let pickerHost = "music-app"
    private static let bopHost = "bop"
    private static let item = "id"

    public init?(_ url: URL) {
        guard let address = SchemeAddress(url) else { return nil }
        if address.host == Self.pickerHost, address.isBare {
            self = .musicAppPicker
        } else if address.host == Self.bopHost, let id = address.only(Self.item), Self.isShareID(id) {
            self = .bopPage(id: id)
        } else {
            return nil
        }
    }

    public var url: URL {
        var components = URLComponents()
        components.scheme = SchemeAddress.scheme
        switch self {
        case .musicAppPicker:
            components.host = Self.pickerHost
        case .bopPage(let id):
            components.host = Self.bopHost
            components.queryItems = [URLQueryItem(name: Self.item, value: id)]
        }
        return components.url!
    }

    // Copies `SHARE_ID_PATTERN` in ../libs/bop/src/share-ids.ts.
    static func isShareID(_ id: String) -> Bool {
        id.count == BoppinLinkAddresses.shareIDLength && id.wholeMatch(of: /[0-9A-Za-z]+/) != nil
    }
}
