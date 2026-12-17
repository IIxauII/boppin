import Foundation
import Observation

/// Which of the First-open slides shows. The scene keeps it by its raw value.
public enum FirstOpenSlide: Int, Sendable {
    case closed, howToShare, whereLinksOpen
}

/// The first-open slides, shown once, and the one-time "Go straight to … next time?" question for a person who
/// skipped slide 2. Beside the Saved music app, the boppin app keeps only whether each was shown: which music app was
/// opened stays in memory.
@MainActor @Observable public final class FirstOpen {
    /// Set as the slides open, not as they close, so a person who leaves on slide 1 doesn't see them again.
    private var slidesShown: Bool
    /// Also set by a choice on slide 2: that person has their answer.
    public private(set) var nextTimeAsked: Bool
    public private(set) var asking: MusicApp?
    @ObservationIgnored private var firstOpened: MusicApp?
    @ObservationIgnored private var wentAwayAfterOpening = false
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

    /// The slide the boppin app opens on (`../libs/catalog/cases/first-open-slides.json`). `kept` is the one the scene
    /// kept: the slide that showed when the system ended the boppin app, none when the person closed it.
    public func slideOnOpening(kept: FirstOpenSlide) -> FirstOpenSlide {
        guard !slidesShown else { return kept }
        slidesShown = true
        defaults.set(true, forKey: Self.slidesKey)
        return .howToShare
    }

    /// Next on slide 1.
    public static func slideAfterHowToShare(_ listed: Result<MusicApps, Refusal>?) -> FirstOpenSlide {
        skipsWhereLinksOpen(listed) ? .closed : .whereLinksOpen
    }

    public func chose(_ musicApp: MusicApp) {
        saved.save(musicApp)
        settleNextTime()
    }

    /// Without a connection, or any answer to list from, slide 2 would be an empty list: it is skipped as if Not now
    /// was tapped.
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

    /// A Saved music app set in Settings in the meantime settles the question unasked: only the first music app
    /// opened counts.
    public func cameBack() {
        guard wentAwayAfterOpening, let musicApp = firstOpened, !nextTimeAsked else { return }
        if saved.id == nil { asking = musicApp }
        settleNextTime()
    }

    /// A question left unanswered is gone with its Bop page (`../libs/catalog/cases/next-time.json`), and asked no more.
    public func leftBopPage() {
        asking = nil
    }

    /// A music app saved in Settings while the question was up is kept: it is the person's later choice.
    public func answer(yes: Bool) {
        guard let musicApp = asking else { return }
        if yes, saved.id == nil { saved.save(musicApp) }
        asking = nil
    }

    private func settleNextTime() {
        nextTimeAsked = true
        defaults.set(true, forKey: Self.nextTimeKey)
    }

    /// For a Screens run: each launch starts as a person past the slides with nothing asked, or, for the test of the
    /// slides themselves, as a new person.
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
