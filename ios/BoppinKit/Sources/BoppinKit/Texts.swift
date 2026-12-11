import Foundation

/// The texts a person reads, from `Localizable.xcstrings`, which `../libs/texts/generate.mjs` writes.
/// The system picks the language: German when the device's order or the boppin app's own language
/// setting puts it before English, English otherwise.
public enum Texts {
    public static var pasteBoxPlaceholder: LocalizedStringResource { text("pasteBoxPlaceholder") }
    public static var pasteBoxBopping: LocalizedStringResource { text("pasteBoxBopping") }
    public static var tryAgain: LocalizedStringResource { text("tryAgain") }
    public static var copyLink: LocalizedStringResource { text("copyLink") }
    public static var copied: LocalizedStringResource { text("copied") }
    public static var share: LocalizedStringResource { text("share") }
    public static var close: LocalizedStringResource { text("close") }
    public static var failedTitle: LocalizedStringResource { text("failedTitle") }
    public static var takingAWhile: LocalizedStringResource { text("takingAWhile") }
    public static var boppinTakingAWhile: LocalizedStringResource { text("boppinTakingAWhile") }
    public static var songSearchListLabel: LocalizedStringResource { text("songSearchListLabel") }
    public static var songSearchLinkRow: LocalizedStringResource { text("songSearchLinkRow") }
    public static var songSearchIsrcRow: LocalizedStringResource { text("songSearchIsrcRow") }

    /// A note under the Paste box, as boppin.de's says it.
    public static func says(_ note: PasteBox.Note, locale: Locale = .current) -> String {
        switch note {
        case .finding: string("songSearchFinding", locale: locale)
        case .noneFound: string("songSearchNone", locale: locale)
        case .keepTyping: says(Refusal(code: "songSearchShort", values: ["letters": String(PasteBoxRules.minLetters)], canRetry: false), locale: locale)
        case .emptyBox: string("songSearchEmpty", locale: locale)
        case .refused(let refusal): says(refusal, locale: locale)
        }
    }

    /// What a screen reader is told of a paste's wait, which shows no words, and a refusal's reason as the note says it.
    public static func spoken(_ told: PasteBox.Told, locale: Locale = .current) -> String {
        switch told {
        case .bopping: string("pasteBoxBopping", locale: locale)
        case .takingAWhile: string("takingAWhile", locale: locale)
        case .refused(let refusal): says(refusal, locale: locale)
        }
    }

    public static var listenOn: LocalizedStringResource { text("listenOn") }
    public static var moreMusicApps: LocalizedStringResource { text("moreMusicApps") }
    public static var expanded: LocalizedStringResource { text("expanded") }
    public static var collapsed: LocalizedStringResource { text("collapsed") }
    public static var privacyLink: LocalizedStringResource { text("privacyLink") }
    public static var settings: LocalizedStringResource { text("settings") }
    public static var changeMenuLabel: LocalizedStringResource { text("changeMenuLabel") }
    public static var askEachTime: LocalizedStringResource { text("askEachTime") }
    public static var savedMusicAppKept: LocalizedStringResource { text("savedMusicAppKept") }
    public static var sourceCode: LocalizedStringResource { text("sourceCode") }
    public static var version: LocalizedStringResource { text("version") }
    public static var howToShare: LocalizedStringResource { text("howToShare") }
    public static var howToShareTapShare: LocalizedStringResource { text("howToShareTapShare") }
    public static var howToShareTapMore: LocalizedStringResource { text("howToShareTapMore") }
    public static var howToShareTapBoppin: LocalizedStringResource { text("howToShareTapBoppin") }
    public static var howToShareActions: LocalizedStringResource { text("howToShareActions") }
    public static var next: LocalizedStringResource { text("next") }
    public static var done: LocalizedStringResource { text("done") }
    public static var whereLinksOpen: LocalizedStringResource { text("whereLinksOpen") }
    public static var notNow: LocalizedStringResource { text("notNow") }
    public static var nextTimeYes: LocalizedStringResource { text("nextTimeYes") }
    public static var nextTimeDetail: LocalizedStringResource { text("nextTimeDetail") }

    public static func nextTimeQuestion(_ musicApp: String, locale: Locale = .current) -> String {
        string("nextTimeQuestion", locale: locale, [musicApp])
    }

    /// How to share's line for Share boppin link, its name in bold as the share sheet shows it.
    public static func howToShareShareBoppinLink(locale: Locale = .current) -> AttributedString {
        line(naming: "shareBoppinLinkTitle", in: "howToShareShareBoppinLink", locale: locale)
    }

    /// How to share's line for Open in boppin, its name in bold as the share sheet shows it.
    public static func howToShareOpenInBoppin(locale: Locale = .current) -> AttributedString {
        line(naming: "openInBoppinTitle", in: "howToShareOpenInBoppin", locale: locale)
    }

    public static func openingIn(_ musicApp: String, locale: Locale = .current) -> String {
        string("openingIn", locale: locale, [musicApp])
    }

    public static func openIn(_ musicApp: String, locale: Locale = .current) -> String {
        string("openIn", locale: locale, [musicApp])
    }

    public static func searchIn(_ musicApp: String, locale: Locale = .current) -> String {
        string("searchIn", locale: locale, [musicApp])
    }

    public static func coverOf(album: String, locale: Locale = .current) -> String {
        string("coverOf", locale: locale, [album])
    }

    public static func coverArtFor(song: String, locale: Locale = .current) -> String {
        string("coverArtFor", locale: locale, [song])
    }

    /// What a refusal says under the Paste box: its own text, then what to paste instead. A code this boppin app
    /// has no text for, or whose values don't fit its text, says the one generic text, with no hint. The Share card
    /// says the refusal's own text alone, `withHint: false`: it has no Paste box to paste into.
    public static func says(_ refusal: Refusal, locale: Locale = .current, withHint: Bool = true) -> String {
        guard let names = refusalValues[refusal.code] else { return generic(locale) }
        var values: [String] = []
        for name in names {
            guard let value = refusal.values[name] else { return generic(locale) }
            values.append(value)
        }
        let said = string(String.LocalizationValue(refusal.code), locale: locale, values)
        guard withHint, let pasteInstead = refusal.pasteInstead, let hint = hint(pasteInstead, locale: locale) else { return said }
        return "\(said) \(hint)"
    }

    /// The value names each refusal's text holds, in the String Catalog's order: sorted, as `%1$@`, `%2$@`.
    /// A code missing here is unknown to this boppin app.
    private static let refusalValues: [String: [String]] = [
        "emptyPasteBox": [],
        "pasteTooLong": [],
        "notALink": [],
        "unknownSite": [],
        "notASourceMusicApp": ["musicApp"],
        "boppinLinkNotABop": [],
        "noSuchBop": [],
        "notASong": [],
        "notASongLink": ["musicApp"],
        "musicAppShortLinkNotASong": [],
        "musicAppHasNoSong": ["musicApp"],
        "isrcNotFound": ["isrc"],
        "songNotFound": [],
        "musicAppNotAnswering": [],
        "lookFailed": [],
        "noSuchEndpoint": [],
        "appTooOld": [],
        "noConnection": [],
        "songSearchShort": ["letters"],
        "songSearchLimit": [],
        "songSearchDown": [],
    ]

    /// A newer Worker's code: updating boppin is what gives it a text.
    private static func generic(_ locale: Locale) -> String {
        string("noSuchEndpoint", locale: locale)
    }

    /// As the Worker writes it for the website (`../worker/src/refusal-text.ts`), from the names the answer gives.
    private static func hint(_ pasteInstead: Refusal.PasteInstead, locale: Locale) -> String? {
        let names = pasteInstead.musicApps.map(\.name)
        guard let last = names.last else { return nil }
        let musicApps = names.count == 1 ? last : string("musicAppsOr", locale: locale, [last, names.dropLast().joined(separator: ", ")])
        // English's "an Apple Music song link": each kind has a text for either article, the same text in German.
        let an = musicApps.first.map { "AEIOU".contains($0) } ?? false
        switch pasteInstead.kind {
        case "songLink": return string(an ? "pasteInsteadSongLinkAn" : "pasteInsteadSongLink", locale: locale, [musicApps])
        case "songLinkOrSong": return string(an ? "pasteInsteadSongLinkOrSongAn" : "pasteInsteadSongLinkOrSong", locale: locale, [musicApps])
        default: return nil
        }
    }

    // The action's title is the text the texts script writes into the action's Info.plist, so the line names it as
    // the share sheet does.
    private static func line(naming title: String.LocalizationValue, in key: String.LocalizationValue, locale: Locale) -> AttributedString {
        let name = string(title, locale: locale)
        var line = AttributedString(string(key, locale: locale, [name]))
        if let range = line.range(of: name) { line[range].inlinePresentationIntent = .stronglyEmphasized }
        return line
    }

    private static func string(_ key: String.LocalizationValue, locale: Locale, _ values: [String] = []) -> String {
        var resource = text(key)
        resource.locale = locale
        let format = String(localized: resource)
        return values.isEmpty ? format : String(format: format, locale: locale, arguments: values.map { $0 as CVarArg })
    }

    // A resource, not a String, so a test can set its locale: String(localized:locale:) formats
    // with the locale but still looks the text up in the system's language.
    private static func text(_ key: String.LocalizationValue) -> LocalizedStringResource {
        LocalizedStringResource(key, bundle: .atURL(Bundle.module.bundleURL))
    }
}
