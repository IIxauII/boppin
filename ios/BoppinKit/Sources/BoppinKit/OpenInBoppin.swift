import Foundation

@MainActor
public final class OpenInBoppin {
    public enum State: Equatable, Sendable {
        case opening
        /// iOS took the address, which doesn't mean that the boppin app is up.
        case opened
        case notTaken
        case didNotOpen
    }

    public enum Reached: Sendable {
        case asked
        case noApplication
        case noCall
    }

    /// iOS may call `answered` on any queue, or never.
    public typealias Open = @MainActor (_ address: URL, _ answered: @escaping @Sendable (Bool) -> Void) -> Reached

    public nonisolated static let givesUpAfter = Duration.seconds(5)

    public private(set) var state = State.opening {
        didSet { if state != oldValue { changed(state) } }
    }

    private let sleep: ShareCard.Sleep
    private let changed: @MainActor (State) -> Void
    private var asked = false

    public init(
        sleep: @escaping ShareCard.Sleep = { try await Task.sleep(for: $0) },
        changed: @escaping @MainActor (State) -> Void = { _ in }
    ) {
        self.sleep = sleep
        self.changed = changed
    }

    /// `shared` is never logged: shared text often names the sharer.
    public func open(_ shared: String, with open: Open) {
        guard !asked else { return }
        asked = true
        guard let address = PasteAddress(text: shared) else {
            state = .notTaken
            return
        }
        let reached = open(address.url) { opened in
            Task { @MainActor in self.heard(opened) }
        }
        guard reached == .asked else {
            state = .didNotOpen
            return
        }
        let sleep = sleep
        Task { [weak self] in
            try? await sleep(Self.givesUpAfter)
            self?.heardNothing()
        }
    }

    private func heard(_ opened: Bool) {
        if opened {
            state = .opened
        } else if state == .opening {
            state = .didNotOpen
        }
    }

    private func heardNothing() {
        if state == .opening {
            state = .didNotOpen
        }
    }
}
