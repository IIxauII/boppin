#if canImport(UIKit)
import SwiftUI
import UIKit

@MainActor
open class ShareCardHost: UIViewController {
    let stage = ShareCardStage()
    private(set) var leaving = false
    private(set) var appeared = false
    private var taken = false
    private var ended = false

    func shareCard() -> ShareCardView {
        ShareCardView(didNotOpen: stage, leave: { [weak self] in self?.leave() })
    }

    func take(_ shared: String) {}

    var cardHasSomethingToShow: Bool { false }

    private func raiseCard() {
        guard appeared, taken, !leaving, cardHasSomethingToShow else { return }
        stage.up = true
    }

    open override func viewDidLoad() {
        super.viewDidLoad()
        // Only this view is cleared, no superview: where iOS ignores `NSExtension…WantsFullScreenPresentation`, the
        // card sits at the foot of the system's own sheet.
        view.backgroundColor = .clear
        let screen = UIHostingController(rootView: shareCard())
        screen.view.backgroundColor = .clear
        addChild(screen)
        screen.view.frame = view.bounds
        screen.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(screen.view)
        screen.didMove(toParent: self)

        let items = extensionContext?.inputItems.compactMap { $0 as? NSExtensionItem } ?? []
        SharedText.read(items) { shared in
            Task { @MainActor in
                guard !self.leaving else { return }
                self.taken = true
                self.take(shared)
                self.raiseCard()
            }
        }
    }

    open override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        appeared = true
        raiseCard()
    }

    open override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        if isBeingDismissed && !leaving {
            leaveWithNoCard()
        }
    }

    func leave() {
        guard !leaving else { return }
        leaving = true
        stage.up = false
        Task {
            try? await Task.sleep(for: ShareCardStage.leaving)
            self.end()
        }
    }

    func leaveWithNoCard() {
        guard !leaving else { return }
        leaving = true
        end()
    }

    func end() {
        guard !ended else { return }
        ended = true
        leaving = true
        extensionContext?.completeRequest(returningItems: nil)
    }
}
#endif
