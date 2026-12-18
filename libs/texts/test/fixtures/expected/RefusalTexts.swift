// Written by libs/texts/generate.mjs from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.
// swift-format-ignore-file

extension Texts {
    /// The value names each refusal's text holds, in the String Catalog's order: sorted, as `%1$@`, `%2$@`.
    /// A code missing here is unknown to this boppin app.
    static let refusalValues: [String: [String]] = [
        "tooLate": ["musicApp", "song"],
    ]
}
