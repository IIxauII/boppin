import Foundation
import Observation

/// The Paste box on the boppin app's first screen: what is in it, and where a paste has got to.
@MainActor @Observable
public final class PasteBox {
    public enum State: Equatable, Sendable {
        case ready
        case bopping
        case refused(Refusal)
        /// The Maker lands on the bop's Bop page; `looking` is true while a look for the bop runs.
        case made(Bop, looking: Bool)

        public var refusal: Refusal? {
            if case .refused(let refusal) = self { refusal } else { nil }
        }

        public var made: Bop? {
            if case .made(let bop, _) = self { bop } else { nil }
        }
    }

    public var text = ""
    public private(set) var state = State.ready

    private let makeBop: @Sendable (String) async -> PasteOutcome
    /// The text of the paste a refusal answered, for Try again; never logged.
    private var refusedPaste: String?

    public init(api: BoppinAPI) {
        makeBop = { text in await api.makeBop(from: text) }
    }

    public init(makeBop: @escaping @Sendable (String) async -> PasteOutcome) {
        self.makeBop = makeBop
    }

    /// Only where trying again can help: a music app that didn't answer, or no connection.
    public var canTryAgain: Bool {
        state.refusal?.canRetry ?? false
    }

    /// Each change to `text`. A refusal goes once the box changes; a link that arrives pasted bops at once,
    /// as on boppin.de (`../libs/paste/cases/link-row.json`). Typed text waits for `submit`.
    public func changed(from old: String, to new: String) async {
        guard state != .bopping, old != new else { return }
        if state.refusal != nil { state = .ready }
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
        case .made(let bop, let looking):
            refusedPaste = nil
            state = .made(bop, looking: looking)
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

    /// SwiftUI's text field tells no paste from typing, so the edit's shape does: typing puts in one character
    /// at a time, a paste more, even over a selection as long as itself.
    public static func arrivedPasted(from old: String, to new: String) -> Bool {
        let old = Array(old)
        let new = Array(new)
        let shorter = min(old.count, new.count)
        var same = 0
        while same < shorter, old[same] == new[same] { same += 1 }
        var sameAtEnd = 0
        while sameAtEnd < shorter - same, old[old.count - 1 - sameAtEnd] == new[new.count - 1 - sameAtEnd] { sameAtEnd += 1 }
        return new.count - same - sameAtEnd > 1
    }

    // `LINK_PATTERN` in ../libs/paste/src/link-url.ts and `ISRC_PATTERN` in ../libs/paste/src/isrc.ts.
    // A bare host and path is not a link here: it goes as words, as on boppin.de.
    static func isLink(_ text: String) -> Bool {
        text.contains(/(?i)https?:\/\/[^\s<>"']+/) || text.hasPrefix("spotify:")
            || text.wholeMatch(of: /(?i)(?:isrc[\s:]*)?[a-z]{2}[-\s]?[a-z0-9]{3}[-\s]?\d{2}[-\s]?\d{5}/) != nil
    }
}
