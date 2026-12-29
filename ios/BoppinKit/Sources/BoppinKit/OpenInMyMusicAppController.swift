#if canImport(UIKit)
import UIKit

@MainActor
open class OpenInMyMusicAppController: OpeningController {
    private lazy var sending = SendingOn(
        savedMusicApp: SavedMusicApp().musicApp,
        api: BoppinAPI(base: BuildSettings.main.apiBase),
        ended: { [weak self] end in self?.finish(opening: end.address()) }
    )
    private var backgroundObserver: ObserverToken?

    override func shareCard() -> ShareCardView {
        ShareCardView(
            card: sending,
            stage: stage,
            tryAgain: { [weak self] in self?.sending.tryAgain() },
            leave: { [weak self] in self?.leave() }
        )
    }

    open override func viewDidLoad() {
        super.viewDidLoad()
        // Home during the wait: nothing may open once the person is elsewhere.
        backgroundObserver = ObserverToken(forName: .NSExtensionHostDidEnterBackground) { [weak self] in
            self?.leave()
        }
    }

    override func take(_ shared: String) {
        sending.send(BuildSettings.main.asShared(shared))
    }

    override var cardHasSomethingToShow: Bool {
        if case .ended = sending.state { false } else { true }
    }

    override func leave() {
        sending.stop()
        super.leave()
    }

    override func end() {
        sending.stop()
        backgroundObserver?.remove()
        backgroundObserver = nil
        super.end()
    }
}
#endif
