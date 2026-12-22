#if canImport(UIKit)
import UIKit

@MainActor
open class OpeningController: ShareCardHost {
    private lazy var call = OpenCall(changed: { [weak self] state in self?.went(state) })
    private var address: URL??
    private var appearing = false

    open func open(_ address: URL, answered: @escaping @Sendable (Bool) -> Void) -> OpenCall.Reached {
        .noCall
    }

    func finish(opening address: URL?) {
        self.address = .some(address)
        openOnceReady()
    }

    // Only once the window is there does the responder chain lead to `UIApplication`.
    open override func viewIsAppearing(_ animated: Bool) {
        super.viewIsAppearing(animated)
        appearing = true
        openOnceReady()
    }

    private func openOnceReady() {
        guard appearing, !leaving, let address else { return }
        call.open(address) { [weak self] address, answered in
            self?.open(address, answered: answered) ?? .noApplication
        }
    }

    private func went(_ state: OpenCall.State) {
        switch state {
        case .opening:
            break
        case .opened, .nothingToOpen:
            // iOS's yes can come after the card is up.
            if stage.up { leave() } else { leaveWithNoCard() }
        case .didNotOpen:
            guard !leaving else { return }
            stage.didNotOpen = true
            stage.up = true
        }
    }
}
#endif
