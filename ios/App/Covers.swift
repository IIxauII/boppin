import BoppinKit
import SwiftUI
import UIKit

/// Covers by address, for the record's label: the first screen's record, the record that lands and the Bop page's own
/// show the same picture from the first frame each has it. A Screens run draws boppin's missing-cover drawing in place
/// of every cover, as its Suggestions and its Bop page do, so a pick's label still shows in its pictures.
@MainActor @Observable
final class Covers {
    private var images: [URL: Image] = [:]
    @ObservationIgnored private var asked: Set<URL> = []
    private static let drawn: Image? = {
        let renderer = ImageRenderer(content: Sleeve(art: nil).frame(width: 250, height: 250))
        renderer.scale = 2
        return renderer.uiImage.map(Image.init(uiImage:))
    }()

    func image(_ url: URL?) -> Image? {
        guard let url else { return nil }
        return BuildSettings.main.screensRun ? Self.drawn : images[url]
    }

    /// Asks for the cover once, again a few times a little apart if it fails, as the Bop page's sleeve does.
    func load(_ url: URL?) {
        guard let url, !BuildSettings.main.screensRun, !asked.contains(url) else { return }
        asked.insert(url)
        Task {
            for attempt in 0..<4 {
                if attempt > 0 { try? await Task.sleep(for: .seconds(2)) }
                if let data = try? await URLSession.shared.data(from: url).0, let picture = UIImage(data: data) {
                    images[url] = Image(uiImage: picture)
                    return
                }
            }
        }
    }
}
