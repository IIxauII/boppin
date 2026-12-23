import Foundation
import Observation

/// Whether Catching is set up, for Settings. Safari tells the boppin app nothing of the sites it lets the extension open,
/// so SafariExtension/background.js tells the native part, which keeps a note in the app group.
@MainActor @Observable public final class Catching {
    public enum State: Equatable, Sendable {
        case off, oneStepLeft, on
    }

    public struct Step: Equatable, Sendable {
        public enum What: Sendable {
            case pickAMusicApp, turnOnTheExtension, allowEverySite
        }

        public let what: What
        public let isDone: Bool
    }

    /// Which of the music apps' sites Safari lets the extension open.
    public enum Sites: String, Sendable {
        case none, some, every
    }

    private struct Note {
        let sites: Sites
        let at: Date
    }

    private struct Answer {
        let isOn: Bool
        let askedAt: Date
    }

    private var note: Note?
    private var answer: Answer?
    @ObservationIgnored private let isExtensionOn: @MainActor () async -> Bool?
    @ObservationIgnored private let defaults: UserDefaults

    private nonisolated static let sitesKey = "safariExtensionSites"
    private nonisolated static let atKey = "safariExtensionSitesAt"

    public init(
        defaults: UserDefaults = .appGroup,
        isExtensionOn: @escaping @MainActor () async -> Bool?
    ) {
        self.defaults = defaults
        self.isExtensionOn = isExtensionOn
    }

    /// `message` is any from the extension: only one that says which sites is a note.
    public nonisolated static func keepNote(
        _ message: Any?, in defaults: UserDefaults = .appGroup, at now: Date = .now
    ) {
        guard let sites = ((message as? [String: Any])?["sites"] as? String).flatMap(Sites.init) else { return }
        defaults.set(sites.rawValue, forKey: sitesKey)
        defaults.set(now, forKey: atKey)
    }

    public func cameToTheFront(at now: Date = .now) {
        note = defaults.string(forKey: Self.sitesKey).flatMap(Sites.init).map {
            Note(sites: $0, at: defaults.object(forKey: Self.atKey) as? Date ?? .distantPast)
        }
        Task {
            guard let isOn = await isExtensionOn(), now >= answer?.askedAt ?? .distantPast else { return }
            answer = Answer(isOn: isOn, askedAt: now)
        }
    }

    /// Safari starts the extension, which leaves the note, only while Allow Extension is on.
    private var isOn: Bool {
        guard let answer else { return note != nil }
        return answer.isOn || (note.map { $0.at > answer.askedAt } ?? false)
    }

    public func state(openingIn musicApp: MusicApp?) -> State {
        guard isOn else { return .off }
        return steps(openingIn: musicApp).allSatisfy(\.isDone) ? .on : .oneStepLeft
    }

    /// For the setup page.
    public func steps(openingIn musicApp: MusicApp?) -> [Step] {
        let pick = Step(what: .pickAMusicApp, isDone: false)
        return (musicApp == nil ? [pick] : []) + [
            Step(what: .turnOnTheExtension, isDone: isOn),
            Step(what: .allowEverySite, isDone: isOn && note?.sites == .every),
        ]
    }

    public var onlySomeSites: Bool {
        isOn && note?.sites == .some
    }
}
