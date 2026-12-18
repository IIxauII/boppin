#if canImport(UIKit)
import SwiftUI
import UIKit

@MainActor
open class OpenInBoppinController: UIViewController {
    private lazy var opening = OpenInBoppin(changed: { [weak self] state in self?.went(state) })
    private let stage = ShareCardStage()
    private var shared: String?
    private var appearing = false
    private var leaving = false

    open func open(_ address: URL, answered: @escaping @Sendable (Bool) -> Void) -> OpenInBoppin.Reached {
        .noCall
    }

    open override func viewDidLoad() {
        super.viewDidLoad()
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

    // Only once the window is there does the responder chain lead to `UIApplication`.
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
            // iOS's yes can come after the card is up.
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
