import BoppinKit
import SwiftUI
import UIKit

@MainActor @Observable
final class Covers {
    private let loads: CoverLoads<UIImage>
    @ObservationIgnored private let memoryWarning: MemoryWarningObserver
    /// A Screens run loads no covers, and a pick's label still has to show in its pictures.
    private static let drawn: Image? = {
        let renderer = ImageRenderer(content: Sleeve(art: nil).frame(width: 250, height: 250))
        renderer.scale = 2
        return renderer.uiImage.map(Image.init(uiImage:))
    }()

    init() {
        let loads = CoverLoads<UIImage>(fetch: { try await Covers.fetch($0) })
        self.loads = loads
        memoryWarning = MemoryWarningObserver { [weak loads] in loads?.clear() }
    }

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

    func loadAnew(_ url: URL?, for place: CoverTries.Place) {
        guard let url, !BuildSettings.main.screensRun else { return }
        loads.loadAnew(url, for: place)
    }

    nonisolated private static func fetch(_ url: URL) async throws -> UIImage {
        let data = try await ShareCard.downloadCover(from: url)
        guard let picture = CoverImage.decode(data) else { throw URLError(.cannotDecodeContentData) }
        return picture
    }
}

private final class MemoryWarningObserver: @unchecked Sendable {
    private let token: any NSObjectProtocol

    init(handler: @escaping @MainActor @Sendable () -> Void) {
        token = NotificationCenter.default.addObserver(
            forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main
        ) { _ in
            Task { @MainActor in handler() }
        }
    }

    deinit {
        NotificationCenter.default.removeObserver(token)
    }
}
