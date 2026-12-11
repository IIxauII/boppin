#if canImport(UIKit)
import LinkPresentation
import SwiftUI
import UIKit

/// Ending the Share entry or Share boppin link, whether from the card or the Second share sheet, leaves the person in
/// their music app with its share sheet closed too. Open for an extension's principal class to subclass, and in
/// BoppinKit, so every entry that shows the Share card does the same.
@MainActor
open class ShareCardController: UIViewController {
    private lazy var card = ShareCard(api: BoppinAPI(base: BuildSettings.main.apiBase))
    private let stage = ShareCardStage()
    private var appeared = false
    private var handingOver = false
    private var leaving = false

    open override func viewDidLoad() {
        super.viewDidLoad()
        // Clear, so the music app's share sheet shows under the dimming where iOS presents the entry full screen
        // (the Share entry's `NSExtensionShareWantsFullScreenPresentation`, Share boppin link's
        // `NSExtensionActionWantsFullScreenPresentation`). No superview's background is touched: where iOS ignores the
        // key, the card sits at the foot of the system's own sheet.
        view.backgroundColor = .clear
        let screen = UIHostingController(rootView: ShareCardView(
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
            Task { @MainActor in await self.bop(shared) }
        }
    }

    // A sheet presented before the view is on screen never shows.
    open override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        appeared = true
        if card.state.handOver == nil {
            stage.up = true
        }
        handOverOnceMade()
    }

    private func bop(_ shared: String) async {
        await card.bop(shared)
        handOverOnceMade()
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
        Task {
            if wasUp { try? await Task.sleep(for: ShareCardStage.leaving) }
            guard !self.leaving else { return }
            self.present(self.secondShareSheet(for: handOver), animated: true)
        }
    }

    private func secondShareSheet(for handOver: ShareCard.HandOver) -> UIActivityViewController {
        let sheet = UIActivityViewController(activityItems: [SecondShareSheetItem(handOver)], applicationActivities: nil)
        // On an iPad the sheet is a popover, which needs somewhere to point: where the card was.
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.maxY - view.safeAreaInsets.bottom, width: 0, height: 0)
        sheet.completionWithItemsHandler = { [weak self] _, _, _, _ in
            MainActor.assumeIsolated { self?.end() }
        }
        return sheet
    }

    /// A bop being made goes on being made by the Worker, as a paste left does.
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

/// The short link alone for the Second share sheet, with the link metadata its header shows: "title · artist" over
/// the link's host, which the system adds, and boppin's record, still, as the picture. No cover is downloaded.
private final class SecondShareSheetItem: NSObject, UIActivityItemSource {
    let link: URL
    let header: String
    let record: UIImage?

    @MainActor init(_ handOver: ShareCard.HandOver) {
        link = handOver.link
        header = handOver.header
        // On white, as the app icon has it: on its own the black disc goes under in a dark sheet.
        let renderer = ImageRenderer(content: StillRecord().padding(14).frame(width: 180, height: 180).background(Color.white))
        renderer.scale = 3
        record = renderer.uiImage
    }

    func activityViewControllerPlaceholderItem(_ activityViewController: UIActivityViewController) -> Any {
        link
    }

    func activityViewController(_ activityViewController: UIActivityViewController, itemForActivityType activityType: UIActivity.ActivityType?) -> Any? {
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
        return metadata
    }
}
#endif
