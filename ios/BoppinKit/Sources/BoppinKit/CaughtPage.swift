import Foundation

/// A music app's page that Safari opened, as the Safari extension's content script (SafariExtension/cover.js) tells of
/// it, and what boppin answers.
public struct CaughtPage: Equatable, Sendable {
    /// The answer's way back to the content script, which drops what comes after its 10 s: a runner's took 0.4 s.
    private static let wayBack: TimeInterval = 0.5

    let address: String
    let openedAt: Date

    public init?(_ message: Any?) {
        guard let message = message as? [String: Any], let address = message["address"] as? String,
            let openedAt = message["openedAt"] as? Double
        else { return nil }
        self.address = address
        self.openedAt = Date(timeIntervalSince1970: openedAt / 1000)
    }

    /// `goTo` is the address the tab goes on to, empty where boppin steps aside.
    @MainActor public func answer(
        for savedMusicApp: MusicApp?,
        settings: BuildSettings = .main,
        api: BoppinAPI = BoppinAPI(base: BuildSettings.main.apiBase),
        socket: @escaping LiveBop.Socket = { LiveBop.webSocket($0) },
        now: Date = .now,
        clock: @escaping @Sendable () -> LiveBop.Clock = { .startingNow() },
        sleep: @escaping ShareCard.Sleep = { try await Task.sleep(for: $0) }
    ) async -> [String: String] {
        let gone = max(0, now.timeIntervalSince(openedAt)) + Self.wayBack
        let end = Answer<SendingOn.End>()
        let sending = SendingOn(
            savedMusicApp: savedMusicApp,
            way: .caught,
            api: api,
            socket: socket,
            clock: { clock().ahead(by: gone) },
            sleep: { try await sleep(max(.zero, $0 - .seconds(gone))) },
            ended: { end.give($0) }
        )
        sending.send(settings.asShared(address))
        return ["goTo": await end.wait()?.addressInSafari(settings)?.absoluteString ?? ""]
    }

    /// A music app's `link` a person picked in boppin, for a browser: `cover.js` leaves its page alone.
    public static func leftAlone(_ link: URL) -> URL {
        var parts = URLComponents(url: link, resolvingAgainstBaseURL: false)
        parts?.fragment = "boppin"
        return parts?.url ?? link
    }
}

extension LiveBop.Clock {
    fileprivate func ahead(by gone: TimeInterval) -> LiveBop.Clock {
        LiveBop.Clock(elapsed: { elapsed() + gone }, wait: { await wait($0 - gone) })
    }
}

extension SendingOn.End {
    fileprivate func addressInSafari(_ settings: BuildSettings) -> URL? {
        switch self {
        case .opensTheBopsLink(let link): settings.musicAppLinkFromSafari(link)
        // Not `ReceiverAddress`: Safari asks before it opens an app by a scheme.
        case .showsTheBopPage(let id):
            settings.apiBase.appending(components: BoppinLinkAddresses.bopPageFolder, id)
                .appending(queryItems: [URLQueryItem(name: BoppinLinkAddresses.waited, value: "1")])
        case .opensTheLinkAsItIs, .picksAMusicApp, .stepsAside, .nothing: nil
        }
    }
}
