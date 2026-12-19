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
        guard let address = URL(string: text) else { throw URLError(.badURL) }
        self = address
    }
}
