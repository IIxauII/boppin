import Foundation
import Observation

@MainActor @Observable
public final class CoverLoads<Picture: Sendable> {
    private var pictures: [URL: Picture] = [:]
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

    public func loadAnew(_ url: URL, for place: CoverTries.Place) {
        failed[url] = nil
        load(url, for: place)
    }
}
