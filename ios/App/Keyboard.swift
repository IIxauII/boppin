import Observation
import UIKit

/// Where the keyboard starts, for views that sit under it. One for the whole app, started at launch: the
/// keyboard is up before the view that needs it shows, and the system tells only the views listening then.
@MainActor @Observable
final class Keyboard {
    static let shared = Keyboard()

    /// In the window; infinity while the keyboard is away.
    private(set) var top = Double.infinity

    @ObservationIgnored private var observers: [NSObjectProtocol] = []

    private init() {
        let center = NotificationCenter.default
        observers.append(center.addObserver(forName: UIResponder.keyboardWillChangeFrameNotification, object: nil, queue: .main) { notification in
            guard let frame = (notification.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue else { return }
            MainActor.assumeIsolated { Keyboard.shared.top = frame.minY }
        })
        observers.append(center.addObserver(forName: UIResponder.keyboardWillHideNotification, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated { Keyboard.shared.top = .infinity }
        })
    }
}
