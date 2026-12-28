import Foundation

/// Removes its `NotificationCenter` observer on `remove()` or deallocation.
public final class ObserverToken: @unchecked Sendable {
    private let center: NotificationCenter
    private let lock = NSLock()
    private var token: (any NSObjectProtocol)?

    public init(
        center: NotificationCenter = .default,
        forName name: Notification.Name,
        queue: OperationQueue? = .main,
        using handler: @escaping @MainActor @Sendable () -> Void
    ) {
        self.center = center
        token = center.addObserver(forName: name, object: nil, queue: queue) { _ in
            Task { @MainActor in handler() }
        }
    }

    public func remove() {
        let current: (any NSObjectProtocol)? = lock.withLock {
            defer { token = nil }
            return token
        }
        if let current {
            center.removeObserver(current)
        }
    }

    deinit {
        remove()
    }
}
