import Foundation
import Observation

public struct ClaimedLink: Equatable, Hashable, Sendable {
    public let id: String
    /// Apple's claim leaves such an address to the browser, except one whose 10 s are over (`waited`) and one where an
    /// item is repeated with an empty value.
    public let neverAutoOpens: Bool

    public init(neverAutoOpening id: String) {
        self.id = id
        neverAutoOpens = true
    }

    public init?(_ url: URL) {
        guard url.scheme == "https", url.host()?.lowercased() == BoppinLinkAddresses.host,
            let components = URLComponents(url: url, resolvingAgainstBaseURL: false)
        else { return nil }
        let path = url.path(percentEncoded: false).split(separator: "/", omittingEmptySubsequences: false)
        guard path.count == 3, path[0].isEmpty, path[1] == BoppinLinkAddresses.bopPageFolder,
            path[2].count == BoppinLinkAddresses.shareIDLength
        else { return nil }
        id = String(path[2])
        neverAutoOpens = (components.queryItems ?? []).contains {
            BoppinLinkAddresses.neverAutoOpens.contains($0.name) && !($0.value ?? "").isEmpty
        }
    }
}

public enum AutoOpen {
    public static let within: TimeInterval = Look.Rules.autoOpenWithin

    public static func opens(_ link: MusicAppLink, foundAt time: TimeInterval, savedMusicApp: String?, maker: Bool)
        -> Bool
    {
        !maker && savedMusicApp != nil && link.id == savedMusicApp && link.real && time < within
    }
}

extension BoppinAPI {
    public func readBop(_ id: String) async -> Result<BopAnswer, Refusal> {
        guard !id.isEmpty, id != ".", id != ".." else { return .failure(.notBoppinsAnswer) }
        return await answer(
            to: apiRequest(base.appending(components: "api", "v1", "bops", id)), read: BopAnswer.init)
    }
}

@MainActor @Observable
public final class ClaimedLinkOpening {
    public enum State {
        case reading
        case bopPage(LiveBop)
        case closed

        public var bopPage: LiveBop? {
            if case .bopPage(let page) = self { page } else { nil }
        }
    }

    public let link: ClaimedLink
    public let savedMusicApp: MusicApp?
    public private(set) var state = State.reading

    @ObservationIgnored private let api: BoppinAPI
    @ObservationIgnored private let socket: LiveBop.Socket
    @ObservationIgnored private let clock: @Sendable () -> LiveBop.Clock
    @ObservationIgnored private let isAway: @MainActor () -> Bool
    @ObservationIgnored private let openMusicApp: @MainActor (URL) -> Void
    @ObservationIgnored private var readStarted: LiveBop.Clock?
    @ObservationIgnored private var autoOpened = false

    public init(
        _ link: ClaimedLink,
        savedMusicApp: MusicApp?,
        api: BoppinAPI,
        socket: @escaping LiveBop.Socket = { LiveBop.webSocket($0) },
        clock: @escaping @Sendable () -> LiveBop.Clock = { .startingNow() },
        isAway: @escaping @MainActor () -> Bool = { false },
        openMusicApp: @escaping @MainActor (URL) -> Void
    ) {
        self.link = link
        self.savedMusicApp = link.neverAutoOpens ? nil : savedMusicApp
        self.api = api
        self.socket = socket
        self.clock = clock
        self.isAway = isAway
        self.openMusicApp = openMusicApp
    }

    var toldAtStart: PasteBox.Told {
        savedMusicApp.map { .openingIn($0.name) } ?? .bopping
    }

    func read(sleep: @escaping ShareCard.Sleep, takingAWhile: @MainActor () -> Void) async -> Result<
        BopAnswer, Refusal
    >? {
        state = .reading
        readStarted = clock()
        let api = api
        let id = link.id
        return await BopWait.answerOrGiveUp(
            asking: { await api.readBop(id) },
            gaveUp: Result<BopAnswer, Refusal>.failure(.notBoppinsAnswer),
            sleep: sleep,
            takingAWhile: takingAWhile
        )
    }

    func show(_ answer: BopAnswer) {
        let page = LiveBop(answer.bop, looking: answer.looking, api: api, socket: socket, clock: readStarted ?? clock())
        { [weak self] link, time in
            self?.found(link, at: time)
        }
        state = .bopPage(page)
        if isAway() { page.wentAway() }
        if let stored = answer.bop.musicApps.first(where: { $0.id == savedMusicApp?.id }) {
            page.tell(stored, foundAt: 0)
        }
    }

    func close() {
        state = .closed
    }

    private func found(_ link: MusicAppLink, at time: TimeInterval) {
        guard !autoOpened, AutoOpen.opens(link, foundAt: time, savedMusicApp: savedMusicApp?.id, maker: false) else {
            return
        }
        autoOpened = true
        openMusicApp(link.url)
    }
}
