import Observation

@MainActor @Observable public final class MusicAppsList {
    public private(set) var listed: Result<MusicApps, Refusal>?
    public private(set) var reads = 0
    @ObservationIgnored private let read: @Sendable () async -> Result<MusicApps, Refusal>

    public init(read: @escaping @Sendable () async -> Result<MusicApps, Refusal>) {
        self.read = read
    }

    public convenience init(api: BoppinAPI) {
        self.init(read: { await api.musicApps() })
    }

    public var reason: Refusal? {
        guard case .failure(let refusal)? = listed, !refusal.isNoAnswer else { return nil }
        return refusal
    }

    public var canTryAgain: Bool {
        if case .failure(let refusal)? = listed { refusal.canRetry } else { false }
    }

    /// `saved` is told here, not by the screen, which may have closed by the time the answer comes.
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
