/// The music apps a Bop page lists: the Saved music app first, then the rest in the Worker's order; the first `shown`
/// of them, then the rest behind More apps (`../libs/catalog/cases/saved-music-app-first.json`).
public struct MusicAppOrder: Equatable, Sendable {
    public let shown: [MusicAppLink]
    public let more: [MusicAppLink]

    /// `saved` is the Saved music app's id; one the list doesn't hold moves nothing.
    public init(_ musicApps: [MusicAppLink], shown: Int, saved: String?) {
        var ordered = musicApps
        if let index = ordered.firstIndex(where: { $0.id == saved }) {
            ordered.insert(ordered.remove(at: index), at: 0)
        }
        let cut = min(max(shown, 0), ordered.count)
        self.shown = Array(ordered[..<cut])
        more = Array(ordered[cut...])
    }

    public init(_ bop: Bop, saved: String?) {
        self.init(bop.musicApps, shown: bop.shown, saved: saved)
    }
}
