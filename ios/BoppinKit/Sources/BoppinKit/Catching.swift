import Foundation
import Observation

/// Safari tells the boppin app nothing of the sites it lets the extension open, so `SafariExtension/background.js` has the
/// native part keep a note of them in the app group.
@MainActor @Observable public final class Catching {
    public enum State: Equatable, Sendable {
        case off, oneStepLeft, on
    }

    public struct Step: Equatable, Sendable {
        public enum What: Sendable {
            case pickAMusicApp, turnOnTheExtension, allowEverySite, allowTheOtherSites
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
    @ObservationIgnored private let isExtensionOn: @MainActor () async -> Bool?
    @ObservationIgnored private let defaults: UserDefaults

    private nonisolated static let noteKey = "safariExtensionSites"
    private nonisolated static let answerKey = "safariExtensionIsOn"

    public init(
        defaults: UserDefaults = .appGroup,
        isExtensionOn: @escaping @MainActor () async -> Bool?
    ) {
        self.defaults = defaults
        self.isExtensionOn = isExtensionOn
    }

    /// `message` is any the extension sends, and only one that says which sites is a note.
    public nonisolated static func keepNote(
        _ message: Any?, in defaults: UserDefaults = .appGroup, at now: Date = .now
    ) {
        guard let sites = ((message as? [String: Any])?["sites"] as? String).flatMap(Sites.init) else { return }
        keep(sites.rawValue, as: noteKey, in: defaults, at: now)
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
    private var isOn: Bool {
        guard let answer else { return note != nil }
        return answer.what || (note.map { $0.at > answer.at } ?? false)
    }

    public func state(openingIn musicApp: MusicApp?) -> State {
        guard isOn else { return .off }
        return steps(openingIn: musicApp).allSatisfy(\.isDone) ? .on : .oneStepLeft
    }

    public func steps(openingIn musicApp: MusicApp?) -> [Step] {
        let pick = Step(what: .pickAMusicApp, isDone: false)
        return (musicApp == nil ? [pick] : []) + [
            Step(what: .turnOnTheExtension, isDone: isOn),
            Step(
                what: isOn && note?.what == .some ? .allowTheOtherSites : .allowEverySite,
                isDone: isOn && note?.what == .every),
        ]
    }
}
