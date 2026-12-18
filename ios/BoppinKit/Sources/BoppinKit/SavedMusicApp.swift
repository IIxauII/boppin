import Foundation
import Observation

/// Kept on the device and never sent to the Worker.
@MainActor @Observable public final class SavedMusicApp {
    /// One the Worker's list no longer holds stays stored, so it counts again once the list holds it again.
    public var id: String? {
        if let list, let storedID, !list.contains(storedID) { return nil }
        return storedID
    }
    /// Stored beside the id so Settings can name it offline, before the Worker's list is read.
    public var name: String? { id == nil ? nil : storedName }
    private var storedID: String?
    private var storedName: String?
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

    public func reset() {
        clear()
        list = nil
        defaults.removeObject(forKey: Self.listKey)
    }
}
