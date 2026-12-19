// Written by `mise run //tools:answer-types` from libs/<subject>/src/answers.ts: a change goes there.
// swift-format-ignore-file

import Foundation

// MARK: - SentBopAnswer
struct SentBopAnswer: Decodable {
    let bop: SentBop
    let looking: Bool

    enum CodingKeys: String, CodingKey {
        case bop = "bop"
        case looking = "looking"
    }
}

// MARK: - SentBop
struct SentBop: Decodable {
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
struct SentMusicAppLink: Decodable {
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
struct SentLiveLinksMessage: Decodable {
    let links: [SentLiveLink]
    let type: SentLiveLinksMessageType

    enum CodingKeys: String, CodingKey {
        case links = "links"
        case type = "type"
    }
}

// MARK: - SentLiveLink
struct SentLiveLink: Decodable {
    let id: String
    let url: String

    enum CodingKeys: String, CodingKey {
        case id = "id"
        case url = "url"
    }
}

enum SentLiveLinksMessageType: String, Decodable {
    case link = "link"
    case snapshot = "snapshot"
}

// MARK: - SentLiveLinksDone
struct SentLiveLinksDone: Decodable {
    let type: SentLiveLinksDoneType

    enum CodingKeys: String, CodingKey {
        case type = "type"
    }
}

enum SentLiveLinksDoneType: String, Decodable {
    case done = "done"
}

// MARK: - SentMusicAppsAnswer
struct SentMusicAppsAnswer: Decodable {
    let musicApps: [SentMusicApp]
    let shown: Int

    enum CodingKeys: String, CodingKey {
        case musicApps = "musicApps"
        case shown = "shown"
    }
}

// MARK: - SentMusicApp
struct SentMusicApp: Decodable {
    let id: String
    let name: String

    enum CodingKeys: String, CodingKey {
        case id = "id"
        case name = "name"
    }
}

// MARK: - SentSuggestionsAnswer
struct SentSuggestionsAnswer: Decodable {
    let kind: String
    let songs: [SentSuggestion]

    enum CodingKeys: String, CodingKey {
        case kind = "kind"
        case songs = "songs"
    }
}

// MARK: - SentSuggestion
struct SentSuggestion: Decodable {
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
struct SentRefusalAnswer: Decodable {
    let refusal: SentRefusal

    enum CodingKeys: String, CodingKey {
        case refusal = "refusal"
    }
}

// MARK: - SentRefusal
struct SentRefusal: Decodable {
    let canRetry: Bool
    let code: String
    @SentNullable var pasteInstead: SentPasteInstead?
    let values: [String: String]

    enum CodingKeys: String, CodingKey {
        case canRetry = "canRetry"
        case code = "code"
        case pasteInstead = "pasteInstead"
        case values = "values"
    }
}

// MARK: - SentPasteInstead
struct SentPasteInstead: Decodable {
    let kind: String
    let musicApps: [SentMusicApp]

    enum CodingKeys: String, CodingKey {
        case kind = "kind"
        case musicApps = "musicApps"
    }
}
