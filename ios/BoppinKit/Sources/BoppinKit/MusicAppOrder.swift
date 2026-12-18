public struct MusicAppOrder: Equatable, Sendable {
    public let shown: [MusicAppLink]
    public let more: [MusicAppLink]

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

    private static let marksStacked = 4
    // TIDAL's Design Guidelines forbid overlapping its diamond.
    private static let neverStacked: Set<String> = ["tidal"]

    /// The music apps whose marks stand on More apps.
    public var marksOnMore: [MusicAppLink] {
        Array(more.filter { !Self.neverStacked.contains($0.id) }.prefix(Self.marksStacked))
    }
}
