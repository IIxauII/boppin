import Foundation

/// The texts a person reads, from `Localizable.xcstrings`, which `../libs/texts/generate.mjs` writes.
/// The system picks the language: German when the device's order or the boppin app's own language
/// setting puts it before English, English otherwise.
public enum Texts {
    public static var pasteBoxPlaceholder: LocalizedStringResource { text("pasteBoxPlaceholder") }

    // A resource, not a String, so a test can set its locale: String(localized:locale:) formats
    // with the locale but still looks the text up in the system's language.
    private static func text(_ key: String.LocalizationValue) -> LocalizedStringResource {
        LocalizedStringResource(key, bundle: .atURL(Bundle.module.bundleURL))
    }
}
