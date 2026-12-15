import BoppinKit
import SwiftUI
import UIKit

/// Covers by address, each tried as `CoverTries` says for its place: a Suggestion's on its row and, picked, on the first
/// screen's record from the pick; the bop's on the Bop page's sleeve from its first frame, loading since the bop's
/// answer. A Screens run draws boppin's missing-cover drawing in place of every cover, as its Suggestions and its Bop
/// page do, so a pick's label still shows in its pictures.
@MainActor @Observable
final class Covers {
    private var images: [URL: Image] = [:]
    /// The covers being tried, and those whose every try failed, with the place each was tried for.
    private var loading: [URL: CoverTries.Place] = [:]
    private var failed: [URL: CoverTries.Place] = [:]
    private static let drawn: Image? = {
        let renderer = ImageRenderer(content: Sleeve(art: nil).frame(width: 250, height: 250))
        renderer.scale = 2
        return renderer.uiImage.map(Image.init(uiImage:))
    }()

    func image(_ url: URL?) -> Image? {
        guard let url else { return nil }
        return BuildSettings.main.screensRun ? Self.drawn : images[url]
    }

    func shows(_ url: URL?, for place: CoverTries.Place) -> CoverTries.Shows {
        if BuildSettings.main.screensRun { return .drawnRecord }
        guard let url else { return CoverTries.shows(place, address: false, loaded: false, failed: false) }
        return CoverTries.shows(place, address: true, loaded: images[url] != nil, failed: failed[url] != nil && loading[url] == nil)
    }

    /// Tries the cover for `place`, once for the address unless it failed for a place that tries it fewer times: a
    /// Suggestion's failed cover is tried again as its bop's sleeve.
    func load(_ url: URL?, for place: CoverTries.Place) {
        guard let url, !BuildSettings.main.screensRun, images[url] == nil, loading[url] == nil else { return }
        if let tried = failed[url], CoverTries.tries(tried) >= CoverTries.tries(place) { return }
        loading[url] = place
        Task {
            let data = await CoverTries.load(url, for: place, fetch: { try await Covers.fetch($0) }, sleep: { try await Task.sleep(for: $0) })
            loading[url] = nil
            if let picture = data.flatMap(UIImage.init(data:)) {
                images[url] = Image(uiImage: picture)
            } else {
                failed[url] = place
            }
        }
    }

    /// A download that isn't a picture fails as one that didn't come.
    nonisolated private static func fetch(_ url: URL) async throws -> Data {
        let data = try await URLSession.shared.data(from: url).0
        guard UIImage(data: data) != nil else { throw URLError(.cannotDecodeContentData) }
        return data
    }
}
