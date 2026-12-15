import Foundation

/// A cover tried at the address its Suggestion or bop gives (`../libs/bop/cases/covers.json`): a Suggestion's once, the
/// Bop page's sleeve's twice, the second try a while after the first failed. Until a cover shows, the drawn record
/// does, but a Suggestion's empty sleeve while its one try runs.
public enum CoverTries {
    public enum Place: Equatable, Sendable {
        case suggestion
        case sleeve
    }

    public enum Shows: Equatable, Sendable {
        case emptySleeve
        case drawnRecord
        case cover
    }

    public static func tries(_ place: Place) -> Int {
        switch place {
        case .suggestion: Look.Times.suggestionCoverTries
        case .sleeve: Look.Times.sleeveCoverTries
        }
    }

    /// What shows for a cover that has an `address` or none, that `loaded`, or `failed` every try.
    public static func shows(_ place: Place, address: Bool, loaded: Bool, failed: Bool) -> Shows {
        if loaded { return .cover }
        if !address || failed { return .drawnRecord }
        return place == .suggestion ? .emptySleeve : .drawnRecord
    }

    /// `fetch`'s picture of `url`, tried up to `tries(place)` times; nil once every try failed, or once the task
    /// asking is cancelled.
    public static func load<Picture: Sendable>(
        _ url: URL,
        for place: Place,
        fetch: @Sendable (URL) async throws -> Picture,
        sleep: ShareCard.Sleep
    ) async -> Picture? {
        for attempt in 0..<tries(place) {
            if attempt > 0 {
                do {
                    try await sleep(.seconds(Look.Times.sleeveCoverApart))
                } catch {
                    return nil
                }
            }
            if Task.isCancelled { return nil }
            if let picture = try? await fetch(url) { return picture }
        }
        return nil
    }
}
