import XCTest

enum ClaimedLinkHandOff {
    case throughTheAssociation
    case handedDirectly
}

extension XCTestCase {
    /// On GitHub's simulators Safari always takes the link: their builds are signed for no team, and boppin.de's claim
    /// file names the team's app ID.
    @MainActor @discardableResult
    func openClaimedLink(_ url: URL, in app: XCUIApplication) -> ClaimedLinkHandOff {
        let safari = XCUIApplication.safari
        XCUIDevice.shared.press(.home)
        XCUIDevice.shared.system.open(url)
        // Safari is asked first, as on an iPad the boppin app stays in front after Home, and for 30 s, as Safari's
        // first launch on a simulator just booted took over 10 s.
        let safariTookIt = safari.wait(for: .runningForeground, timeout: 30)
        let handOff: ClaimedLinkHandOff =
            safariTookIt || !app.wait(for: .runningForeground, timeout: 5) ? .handedDirectly : .throughTheAssociation
        if handOff == .handedDirectly {
            safari.terminate()
            handClaimedLink(url, to: app)
        }
        let said =
            handOff == .throughTheAssociation
            ? "Opened \(url) through the real association"
            : "The real association didn't open \(url): handed it to the boppin app directly"
        print("Claimed link: \(said)")
        XCTContext.runActivity(named: said) { activity in
            let note = XCTAttachment(string: said)
            note.name = "claimed-link-hand-off"
            note.lifetime = .keepAlways
            activity.add(note)
        }
        return handOff
    }

    /// For the Screens tests, which never wait on the internet: Safari would load boppin.de first, and the association
    /// needs Apple's servers.
    @MainActor func handClaimedLink(_ url: URL, to app: XCUIApplication) {
        // This relaunches the boppin app, which then forgets its Saved music app unless the test launched it with
        // `BOPPIN_KEEPS_SAVED_MUSIC_APP=YES`.
        app.open(url)
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 15), "the boppin app didn't open \(url) handed to it")
    }
}
