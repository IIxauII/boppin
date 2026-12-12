import Foundation
import Observation

/// A bop's short link the boppin app claims, as Apple's claim file
/// (`../website/public/.well-known/apple-app-site-association`) does: `https://boppin.de/s/<8 characters>`, unless a
/// query item gives the address its browser meaning. The share ID is taken as it comes: the Worker refuses one that
/// isn't a share ID as a missing bop.
public struct ClaimedLink: Equatable, Hashable, Sendable {
    public let id: String

    /// Apple reads an item given only empty values as not given (`?*` wants one character or more).
    private static let browserOnly = ["music-app", "made", "show"]

    public init?(_ url: URL) {
        guard url.scheme == "https", url.host()?.lowercased() == "boppin.de",
              let components = URLComponents(url: url, resolvingAgainstBaseURL: false)
        else { return nil }
        let path = url.path(percentEncoded: false).split(separator: "/", omittingEmptySubsequences: false)
        guard path.count == 3, path[0].isEmpty, path[1] == "s", path[2].count == 8 else { return nil }
        let items = components.queryItems ?? []
        for name in Self.browserOnly {
            let values = items.filter { $0.name == name }.map { $0.value ?? "" }
            if !values.isEmpty, values.allSatisfy({ !$0.isEmpty }) { return nil }
        }
        id = String(path[2])
    }
}

/// The Auto-open rule boppin.de follows (`../libs/bop/cases/auto-open.json`, `autoOpens` in
/// `../website/src/bop-page-rules.ts`). Times are seconds since the link was opened.
public enum AutoOpen {
    /// Later, a phone may no longer open a music app without a tap (`autoOpenMs`).
    public static let within: TimeInterval = 10

    public static func opens(_ link: MusicAppLink, foundAt time: TimeInterval, savedMusicApp: String?, maker: Bool) -> Bool {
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

        public var isReading: Bool {
            if case .reading = self { true } else { false }
        }

        public var bopPage: LiveBop? {
            if case .bopPage(let page) = self { page } else { nil }
        }
    }

    public let link: ClaimedLink
    /// As it was when the link was opened: Auto-open goes there or nowhere.
    public let savedMusicApp: MusicApp?
    public private(set) var state = State.reading

    @ObservationIgnored private let api: BoppinAPI
    @ObservationIgnored private let socket: LiveBop.Socket
    @ObservationIgnored private let clock: @Sendable () -> LiveBop.Clock
    @ObservationIgnored private let openMusicApp: @MainActor (URL) -> Void
    /// Since the read started: the 10 s and the Live links' 35 s count from there, as boppin.de's count from the page's
    /// loading.
    @ObservationIgnored private var readStarted: LiveBop.Clock?
    @ObservationIgnored private var autoOpened = false

    /// `openMusicApp` opens a real link: in its music app, or in the browser where that isn't installed.
    public init(
        _ link: ClaimedLink,
        savedMusicApp: MusicApp?,
        api: BoppinAPI,
        socket: @escaping LiveBop.Socket = { LiveBop.webSocket($0) },
        clock: @escaping @Sendable () -> LiveBop.Clock = { .startingNow() },
        openMusicApp: @escaping @MainActor (URL) -> Void
    ) {
        self.link = link
        self.savedMusicApp = savedMusicApp
        self.api = api
        self.socket = socket
        self.clock = clock
        self.openMusicApp = openMusicApp
    }

    /// What a screen reader is told as the wait starts: the Saved music app the bop is about to open in, or "bopping"
    /// without one.
    var toldAtStart: PasteBox.Told {
        savedMusicApp.map { .openingIn($0.name) } ?? .bopping
    }

    /// Reads the bop on the wait's clock (`BopWait`), calling `takingAWhile` 2 s in: its answer, the give-up's refusal at
    /// 15 s, or nil once the task waiting is cancelled.
    func read(sleep: @escaping ShareCard.Sleep, takingAWhile: @MainActor () -> Void) async -> Result<BopAnswer, Refusal>? {
        state = .reading
        readStarted = clock()
        let api = api, id = link.id
        return await BopWait.answerOrGiveUp(
            asking: { await api.readBop(id) },
            gaveUp: Result<BopAnswer, Refusal>.failure(.notBoppinsAnswer),
            sleep: sleep,
            takingAWhile: takingAWhile
        )
    }

    /// The read's bop: its Bop page, Auto-opened at once if the Saved music app's real link is stored.
    func show(_ answer: BopAnswer) {
        let page = LiveBop(answer.bop, looking: answer.looking, api: api, socket: socket, clock: readStarted ?? clock()) { [weak self] link, time in
            self?.found(link, at: time)
        }
        state = .bopPage(page)
        if let stored = answer.bop.musicApps.first(where: { $0.id == savedMusicApp?.id }) {
            found(stored, at: 0)
        }
    }

    /// Refused, given up on or left with Back.
    func close() {
        state = .closed
    }

    private func found(_ link: MusicAppLink, at time: TimeInterval) {
        guard !autoOpened, AutoOpen.opens(link, foundAt: time, savedMusicApp: savedMusicApp?.id, maker: false) else { return }
        autoOpened = true
        openMusicApp(link.url)
    }
}
