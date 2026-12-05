import Foundation
import Observation

/// The music app boppin links open in, set and cleared by the person. Kept in the boppin app's own defaults on the
/// device, apart from the browser's Saved music app cookie, and never sent to the Worker: the Bop page moves it to
/// the front itself (`MusicAppOrder`).
@MainActor @Observable public final class SavedMusicApp {
    /// The music app's id, as the Worker names it; nil for Ask each time.
    public private(set) var id: String?
    /// Kept beside the id so Settings can name it offline, before the Worker's list is read.
    public private(set) var name: String?
    @ObservationIgnored private let defaults: UserDefaults

    private static let idKey = "savedMusicApp"
    private static let nameKey = "savedMusicAppName"

    public init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        id = defaults.string(forKey: Self.idKey)
        name = defaults.string(forKey: Self.nameKey)
    }

    public var musicApp: MusicApp? {
        id.map { MusicApp(id: $0, name: name ?? $0) }
    }

    public func save(_ musicApp: MusicApp) {
        defaults.set(musicApp.id, forKey: Self.idKey)
        defaults.set(musicApp.name, forKey: Self.nameKey)
        id = musicApp.id
        name = musicApp.name
    }

    public func clear() {
        defaults.removeObject(forKey: Self.idKey)
        defaults.removeObject(forKey: Self.nameKey)
        id = nil
        name = nil
    }
}
