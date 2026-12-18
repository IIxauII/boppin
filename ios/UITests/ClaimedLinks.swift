import XCTest

/// How a UI test's Claimed link reached the boppin app.
enum ClaimedLinkHandOff {
    case throughTheAssociation
    /// Safari took the link.
    case handedDirectly
}

extension XCTestCase {
    /// Opens `url`, a bop's short link, as a tapped link does: through the boppin app's real association with
    /// boppin.de, from the home screen. Where the simulator has no association, Safari takes the link: it is then
    /// handed to the boppin app directly, and the test says so in its log and in an attachment. On GitHub's
    /// simulators it always is: their builds are signed for no team, and the claim file names the team's app ID.
    /// The caller launches the boppin app first. Either way the boppin app ends in front with the link opened.
    @MainActor @discardableResult
    func openClaimedLink(_ url: URL, in app: XCUIApplication) -> ClaimedLinkHandOff {
        let safari = XCUIApplication.safari
        XCUIDevice.shared.press(.home)
        XCUIDevice.shared.system.open(url)
        // Safari is asked first: on an iPad the boppin app stays in front after Home, beside Safari. Its first launch on a
        // simulator just booted took over 10 s.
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

    /// Hands `url`, a bop's short link, to the boppin app directly, with no association and no Safari: the Screens
    /// tests', which never wait on the internet. Safari would load boppin.de first, and the association needs Apple's
    /// servers; on GitHub's simulators it never worked, and a still-foreground boppin app read as it working.
    /// Relaunches the boppin app with the link: a test that needs what it saved launches it with
    /// `BOPPIN_KEEPS_SAVED_MUSIC_APP=YES`.
    @MainActor func handClaimedLink(_ url: URL, to app: XCUIApplication) {
        app.open(url)
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 15), "the boppin app didn't open \(url) handed to it")
    }
}
