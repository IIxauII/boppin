#if canImport(UIKit)
import SwiftUI
import UIKit

/// Open in boppin's entry point but for the open call itself, which the action's principal class gives in
/// `open(_:answered:)`: it reads what was shared as the other entries do, has `OpenInBoppin` ask iOS once the window,
/// and with it the way to `UIApplication`, is there, and ends as `OpenInBoppin` decides. Its own view is clear, and the
/// Share card shows only to say "Something went wrong"; Close ends the action and the share sheet under it.
@MainActor
open class OpenInBoppinController: UIViewController {
    private lazy var opening = OpenInBoppin(changed: { [weak self] state in self?.went(state) })
    private let stage = ShareCardStage()
    private var shared: String?
    private var appearing = false
    private var leaving = false

    /// The open call: asks iOS to open `address` and says whether it got that far. Overridden by the action's
    /// principal class, where `UIApplication`'s `open` is reached.
    open func open(_ address: URL, answered: @escaping @Sendable (Bool) -> Void) -> OpenInBoppin.Reached {
        .noCall
    }

    open override func viewDidLoad() {
        super.viewDidLoad()
        // Clear, as the Share card's entries are, under `NSExtensionActionWantsFullScreenPresentation`: nothing of
        // boppin's shows on the way.
        view.backgroundColor = .clear
        let screen = UIHostingController(
            rootView: ShareCardView(didNotOpen: stage, leave: { [weak self] in self?.leave() }))
        screen.view.backgroundColor = .clear
        addChild(screen)
        screen.view.frame = view.bounds
        screen.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(screen.view)
        screen.didMove(toParent: self)

        let items = extensionContext?.inputItems.compactMap { $0 as? NSExtensionItem } ?? []
        SharedText.read(items) { shared in
            Task { @MainActor in self.read(shared) }
        }
    }

    // The window, and with it the way up the responder chain to `UIApplication`, is there from here on.
    open override func viewIsAppearing(_ animated: Bool) {
        super.viewIsAppearing(animated)
        appearing = true
        openOnceReady()
    }

    private func read(_ shared: String) {
        self.shared = shared
        openOnceReady()
    }

    private func openOnceReady() {
        guard appearing, let shared else { return }
        opening.open(shared) { [weak self] address, answered in
            self?.open(address, answered: answered) ?? .noApplication
        }
    }

    private func went(_ state: OpenInBoppin.State) {
        switch state {
        case .opening:
            break
        case .opened, .notTaken:
            // A yes that comes once the card is up takes it away first, as Close does.
            if stage.up {
                leave()
            } else if !leaving {
                leaving = true
                end()
            }
        case .didNotOpen:
            if !leaving {
                stage.up = true
            }
        }
    }

    private func leave() {
        guard !leaving else { return }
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
#endif
