import BoppinKit
import SwiftUI
import UIKit

/// PROTOTYPE for #235, never merged. Share boppin link in the share sheet's card: today's Share entry as an
/// action, telling the run's helper when each step happened.
final class CardViewController: UIViewController {
    private lazy var entry = ShareEntry(api: BoppinAPI(base: BuildSettings.main.apiBase))
    private var appeared = false

    override func viewDidLoad() {
        super.viewDidLoad()
        Prototype.mark("card-loaded")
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

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        Prototype.mark("card-appeared")
        appeared = true
        openSecondShareSheet()
    }

    private func bop(_ shared: String) async {
        Prototype.mark("text-read")
        await Prototype.hold(for: shared)
        Prototype.mark("bop-asked")
        await entry.bop(shared)
        Prototype.mark("bop-answered")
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
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 0, height: 0)
        sheet.completionWithItemsHandler = { [weak self] _, _, _, _ in
            MainActor.assumeIsolated { self?.close() }
        }
        Prototype.mark("sheet-presenting")
        present(sheet, animated: true) {
            Prototype.mark("sheet-shown")
        }
    }

    private func close() {
        extensionContext?.completeRequest(returningItems: nil)
    }
}
