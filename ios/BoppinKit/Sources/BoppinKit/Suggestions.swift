import Foundation

public struct Suggestion: Equatable, Hashable, Sendable {
    public let link: String
    public let title: String
    public let artist: String
    public let album: String?
    public let cover: URL?

    public init(link: String, title: String, artist: String, album: String?, cover: URL?) {
        self.link = link
        self.title = title
        self.artist = artist
        self.album = album
        self.cover = cover
    }

    init(_ sent: SentSuggestion) throws {
        self.init(
            link: sent.link, title: sent.title, artist: sent.artist, album: sent.album,
            cover: try sent.cover.map(URL.init(sent:)))
    }
}

public enum SuggestionsOutcome: Equatable, Sendable {
    case songs([Suggestion])
    case link
    case isrc
    case refused(Refusal)

    init(_ sent: SentSuggestionsAnswer) throws {
        let songs = try sent.songs.map(Suggestion.init)
        self =
            switch sent.kind {
            case "link": .link
            case "isrc": .isrc
            // Not `"words"` alone: a newer Worker may add a kind.
            default: .songs(songs)
            }
    }
}

extension BoppinAPI {
    /// The words go in the body, as the address reaches the Worker's logs.
    public func suggestions(for words: String) async -> SuggestionsOutcome {
        switch await post(words, to: "api/v1/suggestions", read: SuggestionsOutcome.init) {
        case .success(let outcome): outcome
        case .failure(let refusal): .refused(refusal)
        }
    }
}
