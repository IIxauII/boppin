#if canImport(UIKit)
import LinkPresentation
import SwiftUI
import UIKit

@MainActor
open class ShareCardController: UIViewController {
    private lazy var card = ShareCard(api: BoppinAPI(base: BuildSettings.main.apiBase))
    private let stage = ShareCardStage()
    private var appeared = false
    private var taken = false
    private var handingOver = false
    private var leaving = false

    open override func viewDidLoad() {
        super.viewDidLoad()
        // Only this view is cleared, no superview: where iOS ignores `NSExtension…WantsFullScreenPresentation`, the
        // card sits at the foot of the system's own sheet.
        view.backgroundColor = .clear
        let screen = UIHostingController(
            rootView: ShareCardView(
                card: card,
                stage: stage,
                tryAgain: { [weak self] in self?.tryAgain() },
                leave: { [weak self] in self?.leave() }
            ))
        screen.view.backgroundColor = .clear
        addChild(screen)
        screen.view.frame = view.bounds
        screen.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(screen.view)
        screen.didMove(toParent: self)

        let items = extensionContext?.inputItems.compactMap { $0 as? NSExtensionItem } ?? []
        SharedText.read(items) { shared in
            Task { @MainActor in await self.take(shared) }
        }
    }

    // A sheet presented before the view is on screen never shows.
    open override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        appeared = true
        raiseCard()
        handOverOnceMade()
    }

    private func take(_ shared: String) async {
        guard ShareCard.takes(shared) else {
            leaving = true
            end()
            return
        }
        taken = true
        raiseCard()
        await card.bop(shared)
        handOverOnceMade()
    }

    private func raiseCard() {
        guard appeared, taken, !leaving, !handingOver, card.state.handOver == nil else { return }
        stage.up = true
    }

    private func tryAgain() {
        Task {
            await card.tryAgain()
            handOverOnceMade()
        }
    }

    private func handOverOnceMade() {
        guard appeared, !leaving, !handingOver, let handOver = card.state.handOver else { return }
        handingOver = true
        let wasUp = stage.up
        stage.up = false
        let card = card
        let cover = Task { () -> Data? in
            // Covers come from the music apps' servers, not from a Screens run's stand-in.
            if BuildSettings.main.screensRun { return nil }
            return await card.cover(of: handOver)
        }
        Task {
            if wasUp { try? await Task.sleep(for: ShareCardStage.leaving) }
            let picture = await cover.value.flatMap { UIImage(data: $0) }
            guard !self.leaving else { return }
            self.present(self.secondShareSheet(for: handOver, cover: picture), animated: true)
        }
    }

    private func secondShareSheet(for handOver: ShareCard.HandOver, cover: UIImage?) -> UIActivityViewController {
        let sheet = UIActivityViewController(
            activityItems: [SecondShareSheetItem(handOver, cover: cover)], applicationActivities: nil)
        // On an iPad the sheet is a popover, which needs somewhere to point.
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(
            x: view.bounds.midX, y: view.bounds.maxY - view.safeAreaInsets.bottom, width: 0, height: 0)
        sheet.completionWithItemsHandler = { [weak self] _, _, _, _ in
            MainActor.assumeIsolated { self?.end() }
        }
        return sheet
    }

    private func leave() {
        guard !leaving, !handingOver else { return }
        leaving = true
        stage.up = false
        Task {
            try? await Task.sleep(for: ShareCardStage.leaving)
            self.end()
        }
    }

    private func end() {
        extensionContext?.completeRequest(returningItems: nil)
    }
}

private final class SecondShareSheetItem: NSObject, UIActivityItemSource {
    let link: URL
    let header: String
    let record: UIImage?
    let cover: UIImage?

    @MainActor init(_ handOver: ShareCard.HandOver, cover: UIImage?) {
        link = handOver.link
        header = handOver.header
        record = ShareSheetRecord.picture
        self.cover = cover
    }

    func activityViewControllerPlaceholderItem(_ activityViewController: UIActivityViewController) -> Any {
        link
    }

    func activityViewController(
        _ activityViewController: UIActivityViewController, itemForActivityType activityType: UIActivity.ActivityType?
    ) -> Any? {
        link
    }

    func activityViewControllerLinkMetadata(_ activityViewController: UIActivityViewController) -> LPLinkMetadata? {
        let metadata = LPLinkMetadata()
        metadata.originalURL = link
        metadata.url = link
        metadata.title = header
        if let record {
            metadata.iconProvider = NSItemProvider(object: record)
        }
        // Messages sends this metadata as it is and never reads boppin.de's preview, so a chat shows no other cover.
        if let cover {
            metadata.imageProvider = NSItemProvider(object: cover)
        }
        return metadata
    }
}
#endif
