import Foundation
import Observation

/// Safari tells the boppin app nothing of the sites it lets the extension open, so `SafariExtension/background.js` has the
/// native part keep a note of them in the app group.
@MainActor @Observable public final class Catching {
    public struct Step: Equatable, Sendable {
        public enum What: Sendable {
            case turnOnTheExtension, allowEverySite, allowTheOtherSites
        }

        public let what: What
        public let isDone: Bool
    }

    public enum Sites: String, Sendable {
        case none, some, every
    }

    private struct Told<Value> {
        let what: Value
        let at: Date
    }

    private var note: Told<Sites>?
    private var answer: Told<Bool>?
    private var isSwitchedOff: Bool
    @ObservationIgnored private let isExtensionOn: @MainActor () async -> Bool?
    @ObservationIgnored private let defaults: UserDefaults

    private nonisolated static let noteKey = "safariExtensionSites"
    private nonisolated static let answerKey = "safariExtensionIsOn"
    private nonisolated static let switchedOffKey = "catchingIsSwitchedOff"

    public init(
        defaults: UserDefaults = .appGroup,
        isExtensionOn: @escaping @MainActor () async -> Bool?
    ) {
        self.defaults = defaults
        self.isExtensionOn = isExtensionOn
        isSwitchedOff = defaults.bool(forKey: Self.switchedOffKey)
    }

    /// `message` is any the extension sends, and only one that says which sites is a note.
    public nonisolated static func keepNote(
        _ message: Any?, in defaults: UserDefaults = .appGroup, at now: Date = .now
    ) {
        guard let sites = ((message as? [String: Any])?["sites"] as? String).flatMap(Sites.init) else { return }
        keep(sites.rawValue, as: noteKey, in: defaults, at: now)
    }

    /// The extension keeps `catches` for its next pages, as iOS lets the boppin app tell it nothing.
    public static func reply(
        to page: CaughtPage?, for savedMusicApp: () -> MusicApp?, in defaults: UserDefaults = .appGroup,
        asking: (CaughtPage, MusicApp?) async -> [String: String] = { await $0.answer(for: $1) }
    ) async -> [String: Any] {
        func musicApp() -> MusicApp? { defaults.bool(forKey: switchedOffKey) ? nil : savedMusicApp() }
        var reply: [String: Any] = [:]
        if let page { reply = await asking(page, musicApp()) }
        // Only now, as a song can take 10 s to find and the extension keeps the answer that comes last.
        reply["catches"] = musicApp() != nil
        return reply
    }

    private nonisolated static func keep(_ what: Any, as key: String, in defaults: UserDefaults, at now: Date) {
        defaults.set(["what": what, "at": now], forKey: key)
    }

    private func kept<Kept, Value>(_ key: String, at now: Date, _ read: (Kept) -> Value?) -> Told<Value>? {
        let kept = defaults.dictionary(forKey: key)
        guard let what = (kept?["what"] as? Kept).flatMap(read), let at = kept?["at"] as? Date else { return nil }
        // Kept before the clock was set back, it would outrank all that is new.
        return Told(what: what, at: at <= now ? at : .distantPast)
    }

    public func cameToTheFront(at now: Date = .now) {
        note = kept(Self.noteKey, at: now, Sites.init)
        answer = kept(Self.answerKey, at: now) { (isOn: Bool) in isOn }
        Task {
            guard let isOn = await isExtensionOn(), now >= answer?.at ?? .distantPast else { return }
            Self.keep(isOn, as: Self.answerKey, in: defaults, at: now)
            answer = Told(what: isOn, at: now)
        }
    }

    /// Safari starts the extension, which leaves the note, only while Allow Extension is on.
    private var isAllowed: Bool {
        guard let answer else { return note != nil }
        return answer.what || (note.map { $0.at > answer.at } ?? false)
    }

    private var sites: Sites { isAllowed ? note?.what ?? .none : .none }

    public var steps: [Step] {
        [
            Step(what: .turnOnTheExtension, isDone: isAllowed),
            Step(what: sites == .some ? .allowTheOtherSites : .allowEverySite, isDone: sites == .every),
        ]
    }

    public func canBeSwitched(openingIn musicApp: MusicApp?) -> Bool {
        musicApp != nil && sites != .none
    }

    public func isOn(openingIn musicApp: MusicApp?) -> Bool {
        canBeSwitched(openingIn: musicApp) && !isSwitchedOff
    }

    public func turn(on: Bool) {
        isSwitchedOff = !on
        defaults.set(!on, forKey: Self.switchedOffKey)
    }
}
