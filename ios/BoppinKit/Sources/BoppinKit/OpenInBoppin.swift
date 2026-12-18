import Foundation

/// Open in boppin: what was shared goes to the boppin app as a `PasteAddress`, with nothing of boppin's shown on the
/// way and no request of its own. The action waits for iOS's answer before it ends (#254): a yes ends it; a no, no way
/// to ask, or no answer within `givesUpAfter` has the Share card say "Something went wrong" with Close alone. A yes
/// means iOS took the address, not that the boppin app is up. A share it can't take ends it as it ends the Share entry,
/// with no card, no message and iOS never asked (`../libs/paste/cases/longest-paste.json`).
@MainActor
public final class OpenInBoppin {
    public enum State: Equatable, Sendable {
        /// iOS is asked, and nothing shows.
        case opening
        /// iOS took the address: the action ends.
        case opened
        /// Nothing to take was shared: the action ends.
        case notTaken
        /// The Share card says "Something went wrong" with Close alone.
        case didNotOpen
    }

    /// Whether the open call reached iOS's `open`, which then answers through its completion handler.
    public enum Reached: Sendable {
        case asked
        /// No `UIApplication` up the responder chain.
        case noApplication
        /// A `UIApplication` with no `open(_:options:completionHandler:)` to call.
        case noCall
    }

    /// Stands for the open call: asks iOS to open `address` and says whether it got that far. `answered` is iOS's
    /// answer, on any queue, maybe never.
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

    /// Asks iOS once to open the boppin app on `shared`. The text is never logged: shared text often names the sharer.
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

    /// A yes ends the action even after the card is up; a no once it is up changes nothing.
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
