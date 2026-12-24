import Foundation
import Observation

/// The scene stores the raw value, so the cases keep their order.
public enum FirstOpenSlide: Int, Sendable {
    case closed, howToShare, whereLinksOpen, sentASong
}

@MainActor @Observable public final class FirstOpen {
    /// Set as the slides open, not as they close, so a person who leaves on slide 1 doesn't see them again.
    private var slidesShown: Bool
    public private(set) var nextTimeAsked: Bool
    public private(set) var asking: MusicApp?
    /// In memory only: the boppin app never stores which music app was opened.
    @ObservationIgnored private var firstOpened: MusicApp?
    @ObservationIgnored private var wentAwayAfterOpening = false
    private var sentToPick = false
    /// False until the slides had their turn: an address can arrive before they open.
    private var pastSlides = false
    @ObservationIgnored private let saved: SavedMusicApp
    @ObservationIgnored private let defaults: UserDefaults

    private static let slidesKey = "firstOpenSlidesShown"
    private static let nextTimeKey = "nextTimeAsked"

    public init(saved: SavedMusicApp, defaults: UserDefaults = .standard) {
        self.saved = saved
        self.defaults = defaults
        slidesShown = defaults.bool(forKey: Self.slidesKey)
        nextTimeAsked = defaults.bool(forKey: Self.nextTimeKey)
    }

    public func slideOnOpening(kept: FirstOpenSlide) -> FirstOpenSlide {
        guard !slidesShown else {
            pastSlides = kept == .closed
            return kept
        }
        pastSlides = false
        slidesShown = true
        defaults.set(true, forKey: Self.slidesKey)
        return .howToShare
    }

    public static func slideAfterHowToShare(_ listed: Result<MusicApps, Refusal>?) -> FirstOpenSlide {
        skipsWhereLinksOpen(listed) ? .closed : .whereLinksOpen
    }

    public func closedSlides() {
        pastSlides = true
    }

    public func sentToPickAMusicApp() {
        sentToPick = true
    }

    public var asksForAMusicApp: Bool {
        sentToPick && pastSlides
    }

    public func askedForAMusicApp() {
        sentToPick = false
    }

    /// Not now picks none.
    public func slideAfterWhereLinksOpen(picked musicApp: MusicApp?) -> FirstOpenSlide {
        sentToPick = false
        guard let musicApp else { return .closed }
        saved.save(musicApp)
        settleNextTime()
        return .sentASong
    }

    public static func skipsWhereLinksOpen(_ listed: Result<MusicApps, Refusal>?) -> Bool {
        if case .failure = listed { true } else { false }
    }

    public func opened(_ musicApp: MusicApp) {
        guard !nextTimeAsked, firstOpened == nil else { return }
        firstOpened = musicApp
    }

    public func wentAway() {
        if firstOpened != nil { wentAwayAfterOpening = true }
    }

    public func cameBack() {
        guard wentAwayAfterOpening, let musicApp = firstOpened, !nextTimeAsked else { return }
        if saved.id == nil { asking = musicApp }
        settleNextTime()
    }

    public func leftBopPage() {
        asking = nil
    }

    public func answer(yes: Bool) {
        guard let musicApp = asking else { return }
        if yes, saved.id == nil { saved.save(musicApp) }
        asking = nil
    }

    private func settleNextTime() {
        nextTimeAsked = true
        defaults.set(true, forKey: Self.nextTimeKey)
    }

    public func reset(asNew: Bool) {
        defaults.removeObject(forKey: Self.nextTimeKey)
        nextTimeAsked = false
        asking = nil
        firstOpened = nil
        wentAwayAfterOpening = false
        slidesShown = !asNew
        defaults.set(slidesShown, forKey: Self.slidesKey)
    }
}
