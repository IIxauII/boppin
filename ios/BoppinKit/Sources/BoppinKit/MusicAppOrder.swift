/// The music apps a Bop page lists, in the Worker's order: the first `shown` of them, then the rest behind More apps
/// (`../libs/catalog/cases/saved-music-app-first.json`).
public struct MusicAppOrder: Equatable, Sendable {
    public let shown: [MusicAppLink]
    public let more: [MusicAppLink]

    public init(_ musicApps: [MusicAppLink], shown: Int) {
        let cut = min(max(shown, 0), musicApps.count)
        self.shown = Array(musicApps[..<cut])
        more = Array(musicApps[cut...])
    }

    public init(_ bop: Bop) {
        self.init(bop.musicApps, shown: bop.shown)
    }
}
