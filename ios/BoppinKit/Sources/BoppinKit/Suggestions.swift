import Foundation

/// A song the Song search found for the words in the Paste box, as `POST /api/v1/suggestions` answers it
/// (`../libs/paste/answers/README.md`).
public struct Suggestion: Decodable, Equatable, Hashable, Sendable {
    /// The text the boppin app pastes when the Suggestion is picked.
    public let link: String
    public let title: String
    public let artist: String
    /// Only when another Suggestion has the same title and artist, to tell the two apart.
    public let album: String?
    public let cover: URL?

    public init(link: String, title: String, artist: String, album: String?, cover: URL?) {
        self.link = link
        self.title = title
        self.artist = artist
        self.album = album
        self.cover = cover
    }
}

public enum SuggestionsOutcome: Equatable, Sendable {
    /// Up to five, in the Worker's order; none when none was found.
    case songs([Suggestion])
    /// The Worker read the words as a link, such as a bare host and path only it can tell from words: the box
    /// shows "Bop this link" for them.
    case link
    /// As `link`, for an ISRC: "Bop this ISRC".
    case isrc
    case refused(Refusal)
}

extension BoppinAPI {
    /// The words go in the body, never the address, which reaches the Worker's logs.
    public func suggestions(for words: String) async -> SuggestionsOutcome {
        switch await post(words, to: "api/v1/suggestions", as: SuggestionsAnswer.self) {
        case .success(let answer):
            switch answer.kind {
            case "link": .link
            case "isrc": .isrc
            // `words`, or a kind a newer Worker adds: its songs, if it has any.
            default: .songs(answer.songs)
            }
        case .failure(let refusal): .refused(refusal)
        }
    }
}

private struct SuggestionsAnswer: Decodable {
    let kind: String
    let songs: [Suggestion]
}
