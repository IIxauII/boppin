import Foundation

public enum Texts {
    public static var pasteBoxPlaceholder: LocalizedStringResource { text("pasteBoxPlaceholder") }
    public static var pasteBoxClear: LocalizedStringResource { text("pasteBoxClear") }
    public static var tryAgain: LocalizedStringResource { text("tryAgain") }
    public static var copyLink: LocalizedStringResource { text("copyLink") }
    public static var copied: LocalizedStringResource { text("copied") }
    public static var share: LocalizedStringResource { text("share") }
    public static var close: LocalizedStringResource { text("close") }
    public static var failedTitle: LocalizedStringResource { text("failedTitle") }
    public static var boppinTakingAWhile: LocalizedStringResource { text("boppinTakingAWhile") }
    public static var songSearchListLabel: LocalizedStringResource { text("songSearchListLabel") }
    public static var songSearchLinkRow: LocalizedStringResource { text("songSearchLinkRow") }
    public static var songSearchIsrcRow: LocalizedStringResource { text("songSearchIsrcRow") }

    public static func says(_ note: PasteBox.Note, locale: Locale = .current) -> String {
        switch note {
        case .finding: string("songSearchFinding", locale: locale)
        case .noneFound: string("songSearchNone", locale: locale)
        case .keepTyping:
            says(
                Refusal(
                    code: "songSearchShort", values: ["letters": String(PasteBoxRules.minLetters)], canRetry: false),
                locale: locale)
        case .emptyBox: string("songSearchEmpty", locale: locale)
        case .refused(let refusal): says(refusal, locale: locale)
        }
    }

    public static func spoken(_ told: PasteBox.Told, locale: Locale = .current) -> String {
        switch told {
        case .bopping: string("pasteBoxBopping", locale: locale)
        case .openingIn(let musicApp): openingIn(musicApp, locale: locale)
        case .takingAWhile: string("takingAWhile", locale: locale)
        case .boppinTakingAWhile: string("boppinTakingAWhile", locale: locale)
        case .refused(let refusal): says(refusal, locale: locale)
        case .tryAgain: string("tryAgain", locale: locale)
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
    public static var sourceCode: LocalizedStringResource { text("sourceCode") }
    public static var version: LocalizedStringResource { text("version") }
    public static var howToShare: LocalizedStringResource { text("howToShare") }
    public static var howToShareLine: LocalizedStringResource { text("howToShareLine") }
    public static var howToShareMore: LocalizedStringResource { text("howToShareMore") }
    public static var shareBoppinLinkTitle: LocalizedStringResource { text("shareBoppinLinkTitle") }
    public static var openInBoppinTitle: LocalizedStringResource { text("openInBoppinTitle") }
    public static var openInMyMusicAppTitle: LocalizedStringResource { text("openInMyMusicAppTitle") }
    public static var next: LocalizedStringResource { text("next") }
    public static var done: LocalizedStringResource { text("done") }
    public static var whereLinksOpen: LocalizedStringResource { text("whereLinksOpen") }
    public static var sentASongTitle: LocalizedStringResource { text("sentASongTitle") }
    public static var setUp: LocalizedStringResource { text("setUp") }
    public static var notNow: LocalizedStringResource { text("notNow") }
    public static var nextTimeYes: LocalizedStringResource { text("nextTimeYes") }
    public static var nextTimeDetail: LocalizedStringResource { text("nextTimeDetail") }

    public static var catchingTitle: LocalizedStringResource { text("catchingTitle") }
    public static var catchingTurnOn: LocalizedStringResource { text("catchingTurnOn") }
    public static var catchingTurnOnPath: LocalizedStringResource { text("catchingTurnOnPath") }
    public static var catchingOpenSettings: LocalizedStringResource { text("catchingOpenSettings") }
    public static var catchingAllowSites: LocalizedStringResource { text("catchingAllowSites") }
    public static var catchingAllowSitesHow: LocalizedStringResource { text("catchingAllowSitesHow") }
    public static var catchingOpenASong: LocalizedStringResource { text("catchingOpenASong") }

    public static func catching(isOn: Bool) -> LocalizedStringResource {
        isOn ? text("catchingOn") : text("catchingOff")
    }

    public static func catchingWhat(openingIn musicApp: MusicApp?, locale: Locale = .current) -> String {
        guard let musicApp else {
            return string("catchingPickFirst", locale: locale, [string("changeMenuLabel", locale: locale)])
        }
        return string("catchingWhat", locale: locale, [musicApp.name])
    }

    public static func nextTimeQuestion(_ musicApp: String, locale: Locale = .current) -> String {
        string("nextTimeQuestion", locale: locale, [musicApp])
    }

    public static func howToSharePicture(locale: Locale = .current) -> String {
        // The String Catalog numbers a text's values in the order of their names.
        string(
            "howToSharePicture", locale: locale,
            [
                string("openInBoppinTitle", locale: locale), string("openInMyMusicAppTitle", locale: locale),
                string("shareBoppinLinkTitle", locale: locale),
            ])
    }

    public static func howToShareSentASong(leadingTo setupPage: URL?, locale: Locale = .current) -> AttributedString {
        let catching = string("catchingTitle", locale: locale)
        var said = AttributedString(
            string("howToShareSentASong", locale: locale, [catching, string("openInMyMusicAppTitle", locale: locale)]))
        if let named = said.range(of: catching, options: .backwards) { said[named].link = setupPage }
        return said
    }

    public static func sentASongShareIt(openingIn musicApp: String, locale: Locale = .current) -> String {
        string("sentASongShareIt", locale: locale, [musicApp])
    }

    public static func sentASongTapTheLink(openingIn musicApp: String, locale: Locale = .current) -> String {
        string("sentASongTapTheLink", locale: locale, [musicApp])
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

    public static func says(_ refusal: Refusal, locale: Locale = .current, withHint: Bool = true) -> String {
        guard let names = refusalValues[refusal.code] else { return generic(locale) }
        var values: [String] = []
        for name in names {
            guard let value = refusal.values[name] else { return generic(locale) }
            values.append(value)
        }
        let said = string(String.LocalizationValue(refusal.code), locale: locale, values)
        guard withHint, let pasteInstead = refusal.pasteInstead, let hint = hint(pasteInstead, locale: locale) else {
            return said
        }
        return "\(said) \(hint)"
    }

    /// For a newer Worker's code: only an update gives it a text, and this one says to update.
    private static func generic(_ locale: Locale) -> String {
        string("noSuchEndpoint", locale: locale)
    }

    private static func hint(_ pasteInstead: Refusal.PasteInstead, locale: Locale) -> String? {
        let names = pasteInstead.musicApps.map(\.name)
        guard let last = names.last else { return nil }
        let musicApps =
            names.count == 1
            ? last : string("musicAppsOr", locale: locale, [last, names.dropLast().joined(separator: ", ")])
        let an = musicApps.first.map { "AEIOU".contains($0) } ?? false
        switch pasteInstead.kind {
        case "songLink":
            return string(an ? "pasteInsteadSongLinkAn" : "pasteInsteadSongLink", locale: locale, [musicApps])
        case "songLinkOrSong":
            return string(
                an ? "pasteInsteadSongLinkOrSongAn" : "pasteInsteadSongLinkOrSong", locale: locale, [musicApps])
        default: return nil
        }
    }

    private static func string(_ key: String.LocalizationValue, locale: Locale, _ values: [String] = []) -> String {
        var resource = text(key)
        resource.locale = locale
        let format = String(localized: resource)
        return values.isEmpty ? format : String(format: format, locale: locale, arguments: values.map { $0 as CVarArg })
    }

    // A resource, not a String: `String(localized:locale:)` still looks the text up in the system's language.
    private static func text(_ key: String.LocalizationValue) -> LocalizedStringResource {
        LocalizedStringResource(key, bundle: .atURL(Bundle.module.bundleURL))
    }
}
