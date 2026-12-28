import Foundation

/// A field that may be null, but not missing. A plain optional reads a missing one as nil too.
@propertyWrapper struct SentNullable<Value: Decodable>: Decodable {
    let wrappedValue: Value?

    init(from decoder: any Decoder) throws {
        wrappedValue = try decoder.singleValueContainer().decode(Value?.self)
    }
}

extension URL {
    // Copies `plainHttpsUrl` in ../libs/catalog/src/catalog.ts.
    public var isHTTPS: Bool {
        let text = absoluteString
        guard text == text.trimmingCharacters(in: .whitespacesAndNewlines),
            scheme?.lowercased() == "https",
            host()?.isEmpty == false,
            user() == nil,
            password() == nil,
            port == nil
        else { return false }
        let authorityPattern = #/^https://([^/?#\s]+)(?:[/?#]|$)/#.ignoresCase()
        guard let authority = text.firstMatch(of: authorityPattern)?.output.1 else { return false }
        return !authority.contains(where: { $0 == "@" || $0 == ":" || $0 == "\\" })
    }

    init(sent text: String) throws {
        // `URL(string:)` also takes "hello", as an address relative to another.
        guard let address = URL(string: text), address.isHTTPS else {
            throw URLError(.badURL)
        }
        self = address
    }
}
