import Foundation
import Observation

/// Follows ../libs/bop/cases/sending-a-song-link-on.json.
@MainActor @Observable
public final class SendingOn: OnTheShareCard {
    /// Through Open in my music app, or by Catching.
    public enum Way: Sendable {
        case shared
        case caught
    }

    public enum End: Equatable, Sendable {
        case opensTheLinkAsItIs(URL)
        case opensTheBopsLink(URL)
        case showsTheBopPage(id: String)
        case picksAMusicApp
        case stepsAside
        case nothing
    }

    public enum State: Equatable, Sendable {
        case waiting
        case refused(Refusal)
        case ended(End)
    }

    public private(set) var state = State.waiting
    public private(set) var told: [PasteBox.Told] = []

    private let savedMusicApp: MusicApp?
    private let way: Way
    private let api: BoppinAPI
    private let socket: LiveBop.Socket
    private let clock: @Sendable () -> LiveBop.Clock
    private let sleep: ShareCard.Sleep
    private let ended: @MainActor (End) -> Void
    @ObservationIgnored private var asked: String?
    @ObservationIgnored private var running: Task<Void, Never>?
    @ObservationIgnored private var madeBop: String?
    @ObservationIgnored private var stopped = false

    /// `ended` hears what the rule ends in, and nothing after `stop()`.
    public init(
        savedMusicApp: MusicApp?,
        way: Way = .shared,
        api: BoppinAPI,
        socket: @escaping LiveBop.Socket = { LiveBop.webSocket($0) },
        clock: @escaping @Sendable () -> LiveBop.Clock = { .startingNow() },
        sleep: @escaping ShareCard.Sleep = { try await Task.sleep(for: $0) },
        ended: @escaping @MainActor (End) -> Void
    ) {
        self.savedMusicApp = savedMusicApp
        self.way = way
        self.api = api
        self.socket = socket
        self.clock = clock
        self.sleep = sleep
        self.ended = ended
    }

    public var refusal: Refusal? {
        if case .refused(let refusal) = state { refusal } else { nil }
    }

    public func send(_ shared: String) {
        guard !stopped else { return }
        guard PasteBoxRules.fits(shared), PasteBoxRules.onArrival(shared, arrived: .typed) == .linkRow else {
            return end(unlessCaught(.nothing))
        }
        guard let savedMusicApp else { return end(unlessCaught(.picksAMusicApp)) }
        if let link = PasteBoxRules.link(in: shared), link.isOnLinkHost(of: savedMusicApp.id) {
            return end(unlessCaught(.opensTheLinkAsItIs(link)))
        }
        asked = shared
        ask(shared, for: savedMusicApp)
    }

    public func tryAgain() {
        guard !stopped, canTryAgain, let asked, let savedMusicApp else { return }
        ask(asked, for: savedMusicApp)
    }

    public func stop() {
        stopped = true
        running?.cancel()
        if state == .waiting { state = .ended(.nothing) }
    }

    private func unlessCaught(_ end: End) -> End {
        way == .caught ? .stepsAside : end
    }

    private func end(_ end: End) {
        state = .ended(end)
        ended(end)
    }

    private func ask(_ shared: String, for musicApp: MusicApp) {
        state = .waiting
        told.append(.openingIn(musicApp.name))
        madeBop = nil
        let clock = clock()
        running = Task {
            let outcome = await BopWait.answerOrGiveUp(
                asking: { await self.outcome(of: shared, for: musicApp, on: clock) },
                gaveUp: State.refused(.notBoppinsAnswer),
                sleep: sleep,
                takingAWhile: { told.append(.takingAWhile) }
            )
            guard !Task.isCancelled, let outcome else { return }
            switch outcome {
            case .ended(let end): self.end(end)
            case .refused(let refusal):
                if let madeBop {
                    end(.showsTheBopPage(id: madeBop))
                } else if way == .caught {
                    end(.stepsAside)
                } else {
                    state = .refused(refusal)
                    told.append(.endedOnTheShareCard(by: refusal))
                }
            case .waiting: break
            }
        }
    }

    private func outcome(of shared: String, for musicApp: MusicApp, on clock: LiveBop.Clock) async -> State {
        let bop: Bop
        let looking: Bool
        switch await api.makeBop(from: shared) {
        case .refused(let refusal): return .refused(refusal)
        case .made(let made, let stillLooking): (bop, looking) = (made, stillLooking)
        }
        // A bop that comes after the give-up must not count for the try after it.
        guard !Task.isCancelled else { return .waiting }
        madeBop = bop.id
        let opens: @MainActor (MusicAppLink, TimeInterval) -> Bool = {
            AutoOpen.opens($0, foundAt: $1, savedMusicApp: musicApp.id, maker: false)
        }
        if let stored = bop.musicApps.first(where: { opens($0, 0) }) { return .ended(.opensTheBopsLink(stored.url)) }
        let found = Answer<End>()
        let page = LiveBop(bop, looking: looking, api: api, socket: socket, clock: clock) { link, time in
            if opens(link, time) { found.give(.opensTheBopsLink(link.url)) }
        }
        let listening = Task {
            await page.listen()
            found.give(.showsTheBopPage(id: bop.id))
        }
        defer { listening.cancel() }
        return await found.wait().map(State.ended) ?? .waiting
    }
}

extension SendingOn.End {
    public func address(in settings: BuildSettings = .main) -> URL? {
        switch self {
        case .opensTheLinkAsItIs(let link), .opensTheBopsLink(let link): settings.musicAppLink(link)
        case .showsTheBopPage(let id): ReceiverAddress.bopPage(id: id).url
        case .picksAMusicApp: ReceiverAddress.musicAppPicker.url
        case .stepsAside, .nothing: nil
        }
    }
}
