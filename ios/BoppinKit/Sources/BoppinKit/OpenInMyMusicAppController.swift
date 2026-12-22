#if canImport(UIKit)
import UIKit

@MainActor
open class OpenInMyMusicAppController: OpeningController {
    private lazy var sending = SendingOn(
        savedMusicApp: SavedMusicApp().musicApp,
        api: BoppinAPI(base: BuildSettings.main.apiBase),
        ended: { [weak self] end in self?.opens(end.address()) }
    )
    private var taken = false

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
        NotificationCenter.default.addObserver(
            forName: .NSExtensionHostDidEnterBackground, object: nil, queue: .main
        ) { [weak self] _ in
            MainActor.assumeIsolated { self?.leave() }
        }
    }

    override func take(_ shared: String) {
        taken = true
        sending.send(BuildSettings.main.asShared(shared))
        raiseCard()
    }

    override func raiseCard() {
        guard appeared, taken, !leaving else { return }
        if case .ended = sending.state { return }
        stage.up = true
    }

    override func leave() {
        sending.stop()
        super.leave()
    }
}
#endif
