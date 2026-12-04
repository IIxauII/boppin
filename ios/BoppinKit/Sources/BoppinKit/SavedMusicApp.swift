import Foundation
import Observation

/// The music app boppin links open in, set and cleared by the person. Kept in the boppin app's own defaults on the
/// device, apart from the browser's Saved music app cookie, and never sent to the Worker: the Bop page moves it to
/// the front itself (`MusicAppOrder`).
@MainActor @Observable public final class SavedMusicApp {
    /// The music app's id, as the Worker names it; nil for "Ask each time".
    public private(set) var id: String?
    @ObservationIgnored private let defaults: UserDefaults

    private static let key = "savedMusicApp"

    public init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        id = defaults.string(forKey: Self.key)
    }

    public func save(_ id: String) {
        defaults.set(id, forKey: Self.key)
        self.id = id
    }

    public func clear() {
        defaults.removeObject(forKey: Self.key)
        id = nil
    }
}
