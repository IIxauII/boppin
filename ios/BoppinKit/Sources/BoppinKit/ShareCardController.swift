#if canImport(UIKit)
import LinkPresentation
import SwiftUI
import UIKit

@MainActor
open class ShareCardController: ShareCardHost {
    private lazy var card = ShareCard(api: BoppinAPI(base: BuildSettings.main.apiBase))
    private var handingOver = false

    override func shareCard() -> ShareCardView {
        ShareCardView(
            card: card,
            stage: stage,
            tryAgain: { [weak self] in self?.tryAgain() },
            leave: { [weak self] in self?.leave() }
        )
    }

    // A sheet presented before the view is on screen never shows.
    open override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        handOverOnceMade()
    }

    override func take(_ shared: String) {
        guard ShareCard.takes(shared) else {
            leaveWithNoCard()
            return
        }
        Task {
            await card.bop(shared)
            handOverOnceMade()
        }
    }

    override var cardHasSomethingToShow: Bool {
        !handingOver && card.state.handOver == nil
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
            if BuildSettings.main.screensRun { return nil }
            return await card.cover(of: handOver)
        }
        Task {
            if wasUp { try? await Task.sleep(for: ShareCardStage.leaving) }
            let picture = await cover.value.flatMap { CoverImage.decode($0) }
            guard !self.leaving else { return }
            guard self.view.window != nil, self.presentedViewController == nil else {
                self.end()
                return
            }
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
            Task { @MainActor [weak self] in self?.end() }
        }
        return sheet
    }

    override func leave() {
        guard !handingOver else { return }
        super.leave()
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
