import Observation
import UIKit

/// Where the keyboard starts, for views that sit under it. One for the whole app, started at launch: the
/// keyboard is up before the view that needs it shows, and the system tells only the views listening then.
@MainActor @Observable
final class Keyboard {
    static let shared = Keyboard()

    /// In the screen's points, which are the window's on an iPhone; infinity while the keyboard is away.
    private(set) var top = Double.infinity

    private init() {
        let center = NotificationCenter.default
        _ = center.addObserver(forName: UIResponder.keyboardWillChangeFrameNotification, object: nil, queue: .main) { notification in
            guard let frame = (notification.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue else { return }
            MainActor.assumeIsolated { Keyboard.shared.top = frame.minY }
        }
        _ = center.addObserver(forName: UIResponder.keyboardWillHideNotification, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated { Keyboard.shared.top = .infinity }
        }
    }

    /// Where a view stops being seen: the keyboard's top, or with the keyboard away, the top of the home
    /// indicator's space.
    var visibleBottom: Double {
        if top.isFinite { return top }
        let window = UIApplication.shared.connectedScenes.lazy.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first
        guard let window else { return .infinity }
        return window.bounds.maxY - window.safeAreaInsets.bottom
    }
}
