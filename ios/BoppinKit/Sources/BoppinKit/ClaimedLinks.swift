import Foundation
import Observation

/// A bop's short link the boppin app claims (`../libs/bop/cases/boppin-link-addresses.json`):
/// `https://boppin.de/s/<8 characters>`. The share ID is taken as it comes: the Worker refuses one that isn't a share
/// ID as a missing bop. `browserOnly` is an address whose query gives it its meaning in the browser: Apple's claim leaves
/// it to the browser, but for an item repeated with an empty value, which opens here with no Auto-open.
public struct ClaimedLink: Equatable, Hashable, Sendable {
    public let id: String
    public let browserOnly: Bool

    public init?(_ url: URL) {
        guard url.scheme == "https", url.host()?.lowercased() == BoppinLinkAddresses.host,
            let components = URLComponents(url: url, resolvingAgainstBaseURL: false)
        else { return nil }
        let path = url.path(percentEncoded: false).split(separator: "/", omittingEmptySubsequences: false)
        guard path.count == 3, path[0].isEmpty, path[1] == BoppinLinkAddresses.bopPageFolder,
            path[2].count == BoppinLinkAddresses.shareIDLength
        else { return nil }
        id = String(path[2])
        browserOnly = (components.queryItems ?? []).contains {
            BoppinLinkAddresses.browserMeaning.contains($0.name) && !($0.value ?? "").isEmpty
        }
    }
}

/// The Auto-open rule boppin.de follows (`../libs/bop/cases/auto-open.json`, `autoOpens` in
/// `../website/src/bop-page-rules.ts`). Times are seconds since the link was opened.
public enum AutoOpen {
    public static let within: TimeInterval = Look.Rules.autoOpenWithin

    public static func opens(_ link: MusicAppLink, foundAt time: TimeInterval, savedMusicApp: String?, maker: Bool)
        -> Bool
    {
        !maker && savedMusicApp != nil && link.id == savedMusicApp && link.real && time < within
    }
}

extension BoppinAPI {
    /// The bop a Claimed link points at. Like its Bop page on boppin.de, a read of a Due bop starts a Re-check and
    /// answers `looking`.
    public func readBop(_ id: String) async -> Result<BopAnswer, Refusal> {
        await answer(to: apiRequest("api/v1/bops/\(id)"), as: BopAnswer.self)
    }
}

/// A Claimed link as the boppin app opens it for a Receiver: its screen is pushed over the first screen and the bop is
/// read on the wait's clock, which the first screen's Paste box runs (`PasteBox.open(_:)`). Then the Saved music app is
/// Auto-opened if its real link is stored, or found by a Live link in time (`AutoOpen`); the Bop page shows either way,
/// and stays after Auto-open. A refusal, the give-up and Back close the screen: the first screen says why.
@MainActor @Observable
public final class ClaimedLinkOpening {
    public enum State {
        case reading
        case bopPage(LiveBop)
        /// Refused, given up on or left with Back: the screen closes, showing what it showed while it waited.
        case closed

        public var bopPage: LiveBop? {
            if case .bopPage(let page) = self { page } else { nil }
        }
    }

    public let link: ClaimedLink
    /// As it was when the link was opened, and none for a browser-only link: Auto-open goes there or nowhere.
    public let savedMusicApp: MusicApp?
    public private(set) var state = State.reading

    @ObservationIgnored private let api: BoppinAPI
    @ObservationIgnored private let socket: LiveBop.Socket
    @ObservationIgnored private let clock: @Sendable () -> LiveBop.Clock
    @ObservationIgnored private let isAway: @MainActor () -> Bool
    @ObservationIgnored private let openMusicApp: @MainActor (URL) -> Void
    /// Since the read started: Auto-open's time and the Live links' count from there, as boppin.de's count from the
    /// page's loading.
    @ObservationIgnored private var readStarted: LiveBop.Clock?
    @ObservationIgnored private var autoOpened = false

    /// `isAway` is whether boppin is in the background, where a read can end. `openMusicApp` opens a real link: in its
    /// music app, or in the browser where that isn't installed.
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
        self.savedMusicApp = link.browserOnly ? nil : savedMusicApp
        self.api = api
        self.socket = socket
        self.clock = clock
        self.isAway = isAway
        self.openMusicApp = openMusicApp
    }

    /// What a screen reader is told as the wait starts: the Saved music app the bop is about to open in, or "bopping"
    /// without one.
    var toldAtStart: PasteBox.Told {
        savedMusicApp.map { .openingIn($0.name) } ?? .bopping
    }

    /// Reads the bop on the wait's clock (`BopWait`): its answer, the give-up's refusal, or nil once the task waiting is
    /// cancelled.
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

    /// The read's bop: its Bop page, Auto-opened at once if the Saved music app's real link is stored, or on coming back
    /// when the read ended while the person was away.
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

    /// Refused, given up on or left with Back.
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
