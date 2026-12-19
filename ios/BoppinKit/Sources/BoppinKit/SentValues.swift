import Foundation

/// A field that may be null, but not missing. A plain optional reads a missing one as nil too.
@propertyWrapper struct SentNullable<Value: Decodable>: Decodable {
    let wrappedValue: Value?

    init(from decoder: any Decoder) throws {
        wrappedValue = try decoder.singleValueContainer().decode(Value?.self)
    }
}

extension URL {
    init(sent text: String) throws {
        // `URL(string:)` also takes "hello", as an address relative to another.
        guard let address = URL(string: text), address.scheme != nil, address.host()?.isEmpty == false else {
            throw URLError(.badURL)
        }
        self = address
    }
}
