import BoppinKit
import SwiftUI
import UIKit

/// The Share entry's entry point, a UIKit view controller as iOS asks of a share extension. It hosts the SwiftUI
/// screen and opens the Second share sheet over it with the short link alone; whatever ends that sheet, sent,
/// copied or closed, ends the Share entry and leaves the person in their music app.
final class ShareViewController: UIViewController {
    private lazy var entry = ShareEntry(api: BoppinAPI(base: BuildSettings.main.apiBase))
    private var appeared = false

    override func viewDidLoad() {
        super.viewDidLoad()
        let screen = UIHostingController(rootView: ShareScreen(
            entry: entry,
            tryAgain: { [weak self] in self?.tryAgain() },
            close: { [weak self] in self?.close() }
        ))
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
    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        appeared = true
        openSecondShareSheet()
    }

    private func bop(_ shared: String) async {
        await entry.bop(shared)
        openSecondShareSheet()
    }

    private func tryAgain() {
        Task {
            await entry.tryAgain()
            openSecondShareSheet()
        }
    }

    private func openSecondShareSheet() {
        guard appeared, presentedViewController == nil, case .handingOver(let link) = entry.state else { return }
        let sheet = UIActivityViewController(activityItems: [link], applicationActivities: nil)
        // On an iPad the sheet is a popover, which needs somewhere to point.
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 0, height: 0)
        sheet.completionWithItemsHandler = { [weak self] _, _, _, _ in
            MainActor.assumeIsolated { self?.close() }
        }
        present(sheet, animated: true)
    }

    private func close() {
        extensionContext?.completeRequest(returningItems: nil)
    }
}
