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
        let token = NotificationCenter.default.addObserver(
            forName: .NSExtensionHostDidEnterBackground, object: nil, queue: .main
        ) { [weak self] _ in
            Task { @MainActor [weak self] in self?.leave() }
        }
        backgroundObserver = ObserverToken(token)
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

private final class ObserverToken: @unchecked Sendable {
    private let lock = NSLock()
    private var token: (any NSObjectProtocol)?

    init(_ token: any NSObjectProtocol) {
        self.token = token
    }

    func remove() {
        let current: (any NSObjectProtocol)? = lock.withLock {
            defer { token = nil }
            return token
        }
        if let current {
            NotificationCenter.default.removeObserver(current)
        }
    }

    deinit {
        remove()
    }
}
#endif
