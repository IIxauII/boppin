import Foundation
import Observation

/// The first-open slides, shown once, and the one-time "Go straight to … next time?" question for a person who
/// skipped slide 2. Beside the Saved music app, the boppin app keeps only whether each was shown.
@MainActor @Observable public final class FirstOpen {
    /// Whether the slides were shown: set as they open, so a person who closes the app on slide 1 doesn't see them
    /// again.
    public private(set) var slidesShown: Bool
    /// Whether "next time?" was asked, or never needs to be: a person who chose on slide 2 has their answer.
    public private(set) var nextTimeAsked: Bool
    /// The music app to ask "next time?" about now, until it is answered or dismissed.
    public private(set) var nextTime: MusicApp?
    /// The first music app opened since launch, and whether boppin went to the background after it opened.
    @ObservationIgnored private var opened: MusicApp?
    @ObservationIgnored private var away = false
    @ObservationIgnored private let defaults: UserDefaults

    private static let slidesKey = "firstOpenSlidesShown"
    private static let nextTimeKey = "nextTimeAsked"

    public init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        slidesShown = defaults.bool(forKey: Self.slidesKey)
        nextTimeAsked = defaults.bool(forKey: Self.nextTimeKey)
    }

    public func slidesOpened() {
        slidesShown = true
        defaults.set(true, forKey: Self.slidesKey)
    }

    /// The person chose on slide 2: the music app is saved, and "next time?" is never asked.
    public func chose(_ musicApp: MusicApp, saved: SavedMusicApp) {
        saved.save(musicApp)
        settleNextTime()
    }

    /// Slide 2 is skipped once the music apps can't be listed, as if Not now was tapped: without a connection there
    /// is nothing to choose from.
    public static func skipsWhereLinksOpen(_ listed: Result<MusicApps, Refusal>?) -> Bool {
        if case .failure = listed { true } else { false }
    }

    /// A tap on a music app's link. Only the first counts, and only while "next time?" is still to be asked.
    public func opened(_ musicApp: MusicApp) {
        guard !nextTimeAsked, opened == nil else { return }
        opened = musicApp
    }

    public func wentAway() {
        if opened != nil { away = true }
    }

    /// boppin is in front again: coming back from the first music app opened asks "next time?", once, unless a Saved
    /// music app was set in the meantime.
    public func cameBack(saved: SavedMusicApp) {
        guard away, let musicApp = opened, !nextTimeAsked else { return }
        away = false
        if saved.id == nil { nextTime = musicApp }
        settleNextTime()
    }

    /// Yes saves the music app; Not now, or the question dismissed any other way, saves nothing. Either way it is
    /// never asked again.
    public func answer(yes: Bool, saved: SavedMusicApp) {
        guard let musicApp = nextTime else { return }
        if yes { saved.save(musicApp) }
        nextTime = nil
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
        nextTime = nil
        opened = nil
        away = false
        slidesShown = !asNew
        defaults.set(slidesShown, forKey: Self.slidesKey)
    }
}
