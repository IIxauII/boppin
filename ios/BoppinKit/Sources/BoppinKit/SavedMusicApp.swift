import Foundation
import Observation

/// Kept on the device and never sent to the Worker.
@MainActor @Observable public final class SavedMusicApp {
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

    /// The entitlements and the App Store profiles of the boppin app, Open in my music app and the Safari extension name
    /// it too.
    public nonisolated static let appGroup = "group.boppin"

    private static let idKey = "savedMusicApp"
    private static let nameKey = "savedMusicAppName"
    private static let listKey = "musicAppsListed"

    public init(defaults: UserDefaults = .appGroup, movingFrom old: UserDefaults? = nil) {
        self.defaults = defaults
        if let old { Self.move(from: old, to: defaults) }
        storedID = defaults.string(forKey: Self.idKey)
        storedName = defaults.string(forKey: Self.nameKey)
        list = defaults.stringArray(forKey: Self.listKey)
    }

    private static func move(from old: UserDefaults, to defaults: UserDefaults) {
        let chosen = defaults.string(forKey: idKey) != nil
        // The id last, so a move cut short is finished at the next launch.
        for key in [nameKey, listKey, idKey] {
            // Before the phone's first unlock the defaults read as empty, and what wasn't read must not be removed.
            guard let value = old.object(forKey: key) else { continue }
            if !chosen { defaults.set(value, forKey: key) }
            // Left there, a choice cleared after the move would come back at the next launch.
            old.removeObject(forKey: key)
        }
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

extension UserDefaults {
    public static var appGroup: UserDefaults { UserDefaults(suiteName: SavedMusicApp.appGroup) ?? .standard }
}
