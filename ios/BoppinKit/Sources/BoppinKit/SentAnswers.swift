// Written by `mise run //tools:answer-types` from libs/<subject>/src/answers.ts: a change goes there.
// swift-format-ignore-file

import Foundation

// MARK: - SentBopAnswer
struct SentBopAnswer: Codable {
    let bop: SentBop
    let looking: Bool

    enum CodingKeys: String, CodingKey {
        case bop = "bop"
        case looking = "looking"
    }
}

// MARK: - SentBop
struct SentBop: Codable {
    let album: String?
    let artist: String
    let cover: String?
    let id: String
    let musicApps: [SentMusicAppLink]
    let shortLink: String
    let shown: Int
    let title: String

    enum CodingKeys: String, CodingKey {
        case album = "album"
        case artist = "artist"
        case cover = "cover"
        case id = "id"
        case musicApps = "musicApps"
        case shortLink = "shortLink"
        case shown = "shown"
        case title = "title"
    }
}

// MARK: - SentMusicAppLink
struct SentMusicAppLink: Codable {
    let id: String
    let name: String
    let real: Bool
    let url: String

    enum CodingKeys: String, CodingKey {
        case id = "id"
        case name = "name"
        case real = "real"
        case url = "url"
    }
}

// MARK: - SentLiveLinksMessage
struct SentLiveLinksMessage: Codable {
    let links: [SentLiveLink]?
    let type: SentLiveLinksMessageType

    enum CodingKeys: String, CodingKey {
        case links = "links"
        case type = "type"
    }
}

// MARK: - SentLiveLink
struct SentLiveLink: Codable {
    let id: String
    let url: String

    enum CodingKeys: String, CodingKey {
        case id = "id"
        case url = "url"
    }
}

enum SentLiveLinksMessageType: String, Codable {
    case done = "done"
    case link = "link"
    case snapshot = "snapshot"
}

// MARK: - SentMusicAppsAnswer
struct SentMusicAppsAnswer: Codable {
    let musicApps: [SentMusicApp]
    let shown: Int

    enum CodingKeys: String, CodingKey {
        case musicApps = "musicApps"
        case shown = "shown"
    }
}

// MARK: - SentMusicApp
struct SentMusicApp: Codable {
    let id: String
    let name: String

    enum CodingKeys: String, CodingKey {
        case id = "id"
        case name = "name"
    }
}

// MARK: - SentSuggestionsAnswer
struct SentSuggestionsAnswer: Codable {
    let kind: String
    let songs: [SentSuggestion]

    enum CodingKeys: String, CodingKey {
        case kind = "kind"
        case songs = "songs"
    }
}

// MARK: - SentSuggestion
struct SentSuggestion: Codable {
    let album: String?
    let artist: String
    let cover: String?
    let link: String
    let title: String

    enum CodingKeys: String, CodingKey {
        case album = "album"
        case artist = "artist"
        case cover = "cover"
        case link = "link"
        case title = "title"
    }
}

// MARK: - SentRefusalAnswer
struct SentRefusalAnswer: Codable {
    let refusal: SentRefusal

    enum CodingKeys: String, CodingKey {
        case refusal = "refusal"
    }
}

// MARK: - SentRefusal
struct SentRefusal: Codable {
    let canRetry: Bool
    let code: String
    let pasteInstead: SentPasteInstead?
    let values: [String: String]

    enum CodingKeys: String, CodingKey {
        case canRetry = "canRetry"
        case code = "code"
        case pasteInstead = "pasteInstead"
        case values = "values"
    }
}

// MARK: - SentPasteInstead
struct SentPasteInstead: Codable {
    let kind: String
    let musicApps: [SentMusicApp]

    enum CodingKeys: String, CodingKey {
        case kind = "kind"
        case musicApps = "musicApps"
    }
}
