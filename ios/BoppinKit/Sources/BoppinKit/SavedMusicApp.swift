import Foundation
import Observation

/// The music app boppin links open in, set and cleared by the person. Kept in the boppin app's own defaults on the
/// device, apart from the browser's Saved music app cookie, and never sent to the Worker: the Bop page moves it to
/// the front itself (`MusicAppOrder`). It counts only while the Worker's list of music apps holds it
/// (`../libs/catalog/cases/saved-music-app-listed.json`), by the list last read, which is kept with it across launches:
/// one the list no longer holds counts as Ask each time, and stays stored, so it counts again once the list holds it
/// again.
@MainActor @Observable public final class SavedMusicApp {
    /// The music app's id, as the Worker names it; nil for Ask each time.
    public var id: String? {
        if let list, let storedID, !list.contains(storedID) { return nil }
        return storedID
    }
    /// Kept beside the id so Settings can name it offline, before the Worker's list is read.
    public var name: String? { id == nil ? nil : storedName }
    private var storedID: String?
    private var storedName: String?
    /// The ids of the Worker's list as last read, in this launch or an earlier one; nil before one was read.
    private var list: [String]?
    @ObservationIgnored private let defaults: UserDefaults

    private static let idKey = "savedMusicApp"
    private static let nameKey = "savedMusicAppName"
    private static let listKey = "musicAppsListed"

    public init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        storedID = defaults.string(forKey: Self.idKey)
        storedName = defaults.string(forKey: Self.nameKey)
        list = defaults.stringArray(forKey: Self.listKey)
    }

    public var musicApp: MusicApp? {
        id.map { MusicApp(id: $0, name: name ?? $0) }
    }

    /// The Worker's list as read; a list that couldn't be read is never given, and changes nothing.
    public func listed(_ musicApps: MusicApps) {
        remember(musicApps.musicApps.map(\.id))
    }

    public func save(_ musicApp: MusicApp) {
        defaults.set(musicApp.id, forKey: Self.idKey)
        defaults.set(musicApp.name, forKey: Self.nameKey)
        storedID = musicApp.id
        storedName = musicApp.name
        // A Bop page can offer a music app the Worker listed only after the list was last read.
        if let list, !list.contains(musicApp.id) { remember(list + [musicApp.id]) }
    }

    public func clear() {
        defaults.removeObject(forKey: Self.idKey)
        defaults.removeObject(forKey: Self.nameKey)
        storedID = nil
        storedName = nil
    }

    private func remember(_ ids: [String]) {
        list = ids
        defaults.set(ids, forKey: Self.listKey)
    }

    /// For a Screens run: each launch starts with none saved and no list read.
    public func reset() {
        clear()
        list = nil
        defaults.removeObject(forKey: Self.listKey)
    }
}
