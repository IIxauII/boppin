import Foundation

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
        case .suggestion: Look.Rules.suggestionCoverTries
        case .sleeve: Look.Rules.sleeveCoverTries
        }
    }

    public static func shows(_ place: Place, address: Bool, loaded: Bool, failed: Bool) -> Shows {
        if loaded { return .cover }
        if !address || failed { return .drawnRecord }
        return place == .suggestion ? .emptySleeve : .drawnRecord
    }

    /// `tries` is asked again after each failure, as a place with more tries may ask for the cover meanwhile, on the
    /// main actor, so none asks between the last failure and the answer.
    @MainActor public static func load<Picture: Sendable>(
        _ url: URL,
        tries: () -> Int,
        fetch: @Sendable (URL) async throws -> Picture,
        sleep: ShareCard.Sleep
    ) async -> Picture? {
        var tried = 0
        while tried < tries() {
            if tried > 0 {
                do {
                    try await sleep(.seconds(Look.Rules.sleeveCoverApart))
                } catch {
                    return nil
                }
            }
            if Task.isCancelled { return nil }
            if let picture = try? await fetch(url) { return picture }
            tried += 1
        }
        return nil
    }
}
