import Foundation
import Observation

/// The music app boppin links open in, set and cleared by the person. Kept in the boppin app's own defaults on the
/// device, apart from the browser's Saved music app cookie, and never sent to the Worker: the Bop page moves it to
/// the front itself (`MusicAppOrder`). It counts only while the Worker's list of music apps holds it
/// (`../libs/catalog/cases/saved-music-app-listed.json`): one the list no longer holds counts as Ask each time, and
/// stays stored, so it counts again once the list holds it again.
@MainActor @Observable public final class SavedMusicApp {
    /// The music app's id, as the Worker names it; nil for Ask each time.
    public var id: String? { Self.counts(storedID, list: list) }
    /// Kept beside the id so Settings can name it offline, before the Worker's list is read.
    public var name: String? { id == nil ? nil : storedName }
    private var storedID: String?
    private var storedName: String?
    /// The ids of the Worker's list as last read in this launch; nil before one was read.
    private var list: [String]?
    @ObservationIgnored private let defaults: UserDefaults

    private static let idKey = "savedMusicApp"
    private static let nameKey = "savedMusicAppName"

    public init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        storedID = defaults.string(forKey: Self.idKey)
        storedName = defaults.string(forKey: Self.nameKey)
    }

    /// The Saved music app that counts, given the Worker's list by ids, or nil where it couldn't be read.
    public nonisolated static func counts(_ saved: String?, list: [String]?) -> String? {
        guard let saved, let list else { return saved }
        return list.contains(saved) ? saved : nil
    }

    public var musicApp: MusicApp? {
        id.map { MusicApp(id: $0, name: name ?? $0) }
    }

    /// The Worker's list as read; a list that couldn't be read is never given, and changes nothing.
    public func listed(_ musicApps: MusicApps) {
        list = musicApps.musicApps.map(\.id)
    }

    public func save(_ musicApp: MusicApp) {
        defaults.set(musicApp.id, forKey: Self.idKey)
        defaults.set(musicApp.name, forKey: Self.nameKey)
        storedID = musicApp.id
        storedName = musicApp.name
    }

    public func clear() {
        defaults.removeObject(forKey: Self.idKey)
        defaults.removeObject(forKey: Self.nameKey)
        storedID = nil
        storedName = nil
    }
}
