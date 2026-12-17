import Observation

/// The Worker's music apps for Settings' Open links in and slide 2 of the First-open slides
/// (`../libs/catalog/cases/music-app-list.json`): read anew each time either opens, and again on Try again, showing
/// that it is being read until the answer. An object, not a value, so a picker already open sees the answer land.
@MainActor @Observable public final class MusicAppsList {
    /// Nil while it is being read.
    public private(set) var listed: Result<MusicApps, Refusal>?
    /// How many times the list was asked for.
    public private(set) var reads = 0
    @ObservationIgnored private let read: @Sendable () async -> Result<MusicApps, Refusal>

    public init(read: @escaping @Sendable () async -> Result<MusicApps, Refusal>) {
        self.read = read
    }

    public convenience init(api: BoppinAPI) {
        self.init(read: { await api.musicApps() })
    }

    /// The reason a refusal gives; none with no answer, which shows Try again alone.
    public var reason: Refusal? {
        guard case .failure(let refusal)? = listed, !refusal.isNoAnswer else { return nil }
        return refusal
    }

    public var canTryAgain: Bool {
        if case .failure(let refusal)? = listed { refusal.canRetry } else { false }
    }

    /// Opening, and Try again. An answer to an earlier read, come late, is passed by. `saved` is told the list here, not
    /// by a screen, which may have closed by then: it counts only while the list holds it.
    public func load(telling saved: SavedMusicApp) async {
        reads += 1
        let this = reads
        listed = nil
        let answer = await read()
        guard this == reads else { return }
        listed = answer
        if case .success(let musicApps) = answer { saved.listed(musicApps) }
    }
}
