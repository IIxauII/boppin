import BoppinKit
import SwiftUI
import UIKit

/// Covers by address, each tried as `CoverTries` says for its place: a Suggestion's on its row and, picked, on the first
/// screen's record from the pick; the bop's on the Bop page's sleeve from its first frame, loading since the bop's
/// answer. A Screens run draws boppin's missing-cover drawing in place of every cover, as its Suggestions and its Bop
/// page do, so a pick's label still shows in its pictures.
@MainActor @Observable
final class Covers {
    private let loads = CoverLoads<UIImage>(fetch: { try await Covers.fetch($0) })
    private static let drawn: Image? = {
        let renderer = ImageRenderer(content: Sleeve(art: nil).frame(width: 250, height: 250))
        renderer.scale = 2
        return renderer.uiImage.map(Image.init(uiImage:))
    }()

    func image(_ url: URL?) -> Image? {
        guard let url else { return nil }
        return BuildSettings.main.screensRun ? Self.drawn : loads.picture(url).map(Image.init(uiImage:))
    }

    func shows(_ url: URL?, for place: CoverTries.Place) -> CoverTries.Shows {
        BuildSettings.main.screensRun ? .drawnRecord : loads.shows(url, for: place)
    }

    func load(_ url: URL?, for place: CoverTries.Place) {
        guard let url, !BuildSettings.main.screensRun else { return }
        loads.load(url, for: place)
    }

    /// For new Suggestions, or a Bop page that opens (`CoverLoads.loadAnew`).
    func loadAnew(_ url: URL?, for place: CoverTries.Place) {
        guard let url, !BuildSettings.main.screensRun else { return }
        loads.loadAnew(url, for: place)
    }

    /// A download that isn't a picture fails as one that didn't come.
    nonisolated private static func fetch(_ url: URL) async throws -> UIImage {
        let data = try await URLSession.shared.data(from: url).0
        guard let picture = UIImage(data: data) else { throw URLError(.cannotDecodeContentData) }
        return picture
    }
}
