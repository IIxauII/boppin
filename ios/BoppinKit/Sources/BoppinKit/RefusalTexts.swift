// Written by libs/texts/generate.ts from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.
// swift-format-ignore-file

extension Texts {
    /// A code missing here is unknown to this boppin app.
    static let refusalValues: [String: [String]] = [
        "emptyPasteBox": [],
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
        "pasteLimit": [],
        "noSuchEndpoint": [],
        "appTooOld": [],
        "songSearchShort": ["letters"],
        "songSearchLimit": [],
        "songSearchDown": [],
    ]
}
