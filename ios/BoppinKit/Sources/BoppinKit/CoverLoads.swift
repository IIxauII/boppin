import Foundation
import Observation

/// Covers by address, each tried as `CoverTries` says for the place that asks: a cover asked for as a Suggestion's and,
/// meanwhile or after its one try failed, as the Bop page's sleeve's still gets the sleeve's tries.
@MainActor @Observable
public final class CoverLoads<Picture: Sendable> {
    private var pictures: [URL: Picture] = [:]
    /// The covers being tried, and those whose every try failed, with the place each was tried for.
    private var loading: [URL: CoverTries.Place] = [:]
    private var failed: [URL: CoverTries.Place] = [:]
    @ObservationIgnored private let fetch: @Sendable (URL) async throws -> Picture
    @ObservationIgnored private let sleep: ShareCard.Sleep

    public init(
        fetch: @escaping @Sendable (URL) async throws -> Picture,
        sleep: @escaping ShareCard.Sleep = { try await Task.sleep(for: $0) }
    ) {
        self.fetch = fetch
        self.sleep = sleep
    }

    public func picture(_ url: URL) -> Picture? {
        pictures[url]
    }

    public func shows(_ url: URL?, for place: CoverTries.Place) -> CoverTries.Shows {
        guard let url else { return CoverTries.shows(place, address: false, loaded: false, failed: false) }
        return CoverTries.shows(
            place, address: true, loaded: pictures[url] != nil, failed: failed[url] != nil && loading[url] == nil)
    }

    /// Tries the cover for `place`, unless it is here, or failed as often as `place` tries it.
    public func load(_ url: URL, for place: CoverTries.Place) {
        guard pictures[url] == nil else { return }
        if let trying = loading[url] {
            if CoverTries.tries(place) > CoverTries.tries(trying) { loading[url] = place }
            return
        }
        if let tried = failed[url], CoverTries.tries(tried) >= CoverTries.tries(place) { return }
        loading[url] = place
        Task {
            let picture = await CoverTries.load(
                url, tries: { loading[url].map(CoverTries.tries) ?? 0 }, fetch: fetch, sleep: sleep)
            if let picture {
                pictures[url] = picture
            } else {
                failed[url] = loading[url]
            }
            loading[url] = nil
        }
    }

    /// As `load`, for new Suggestions or a Bop page that opens: a cover that failed before gets its tries again.
    public func loadAnew(_ url: URL, for place: CoverTries.Place) {
        failed[url] = nil
        load(url, for: place)
    }
}
