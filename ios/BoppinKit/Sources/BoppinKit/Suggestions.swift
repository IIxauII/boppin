import Foundation

public struct Suggestion: Decodable, Equatable, Hashable, Sendable {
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
}

public enum SuggestionsOutcome: Equatable, Sendable {
    case songs([Suggestion])
    case link
    case isrc
    case refused(Refusal)
}

extension BoppinAPI {
    /// The words go in the body, as the address reaches the Worker's logs.
    public func suggestions(for words: String) async -> SuggestionsOutcome {
        switch await post(words, to: "api/v1/suggestions", as: SuggestionsAnswer.self) {
        case .success(let answer):
            switch answer.kind {
            case "link": .link
            case "isrc": .isrc
            // Not `"words"` alone: a newer Worker may add a kind.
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
