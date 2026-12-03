import Foundation
import Observation

/// The Paste box on the boppin app's first screen: what is in it, and where a paste has got to.
@MainActor @Observable
public final class PasteBox {
    public enum State: Equatable, Sendable {
        case ready
        case bopping
        /// Shown under the box.
        case refused(Refusal)
        /// The Maker lands on the bop's Bop page.
        case made(Bop)
    }

    public var text = ""
    public private(set) var state = State.ready

    private let makeBop: @Sendable (String) async -> Paste
    /// The text of the paste a refusal answered, for Try again; never logged.
    private var refusedPaste: String?

    public init(api: BoppinAPI) {
        makeBop = { text in await api.makeBop(from: text) }
    }

    public init(makeBop: @escaping @Sendable (String) async -> Paste) {
        self.makeBop = makeBop
    }

    /// Only where trying again can help: a music app that didn't answer, or no connection.
    public var canTryAgain: Bool {
        if case .refused(let refusal) = state { refusal.canRetry } else { false }
    }

    /// Each change to `text`. A refusal goes once the box changes; a link that arrives pasted bops at once,
    /// as on boppin.de (`../libs/paste/cases/link-row.json`). Typed text waits for `submit`.
    public func changed(from old: String, to new: String) async {
        guard state != .bopping, old != new else { return }
        if case .refused = state { state = .ready }
        if PasteBoxRules.arrivedPasted(from: old, to: new), PasteBoxRules.onPaste(new) == .bop {
            await bop(new)
        }
    }

    /// Return on the keyboard: bops what is in the box.
    public func submit() async {
        guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        await bop(text)
    }

    public func tryAgain() async {
        guard canTryAgain, let paste = refusedPaste else { return }
        await bop(paste)
    }

    /// Back from the Bop page: the box is ready for the next paste.
    public func leftBopPage() {
        text = ""
        state = .ready
    }

    private func bop(_ paste: String) async {
        guard state != .bopping else { return }
        state = .bopping
        switch await makeBop(paste) {
        case .made(let bop, _):
            refusedPaste = nil
            state = .made(bop)
        case .refused(let refusal):
            refusedPaste = paste
            state = .refused(refusal)
        }
    }
}

/// The Paste box's rules the boppin apps share with boppin.de's (`../website/src/paste-box-rules.ts`).
public enum PasteBoxRules {
    public enum OnPaste: Equatable, Sendable {
        case bop
        case noRow
    }

    /// What a pasted text does by itself: a link or an ISRC bops at once; words wait.
    public static func onPaste(_ text: String) -> OnPaste {
        isLink(text.trimmingCharacters(in: .whitespacesAndNewlines)) ? .bop : .noRow
    }

    /// A paste puts in more than one character at once; typing, one at a time.
    public static func arrivedPasted(from old: String, to new: String) -> Bool {
        new.count - old.count > 1
    }

    // `LINK_PATTERN` in ../libs/paste/src/link-url.ts and `ISRC_PATTERN` in ../libs/paste/src/isrc.ts.
    // A bare host and path is not a link here: it goes as words, as on boppin.de.
    static func isLink(_ text: String) -> Bool {
        text.contains(/(?i)https?:\/\/[^\s<>"']+/) || text.hasPrefix("spotify:")
            || text.wholeMatch(of: /(?i)(?:isrc[\s:]*)?[a-z]{2}[-\s]?[a-z0-9]{3}[-\s]?\d{2}[-\s]?\d{5}/) != nil
    }
}
