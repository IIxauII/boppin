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
    /// handed to the boppin app directly, and the test says so in its log and in an attachment. The caller
    /// launches the boppin app first. Either way the boppin app ends in front with the link opened.
    @MainActor @discardableResult
    func openClaimedLink(_ url: URL, in app: XCUIApplication) -> ClaimedLinkHandOff {
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        XCUIDevice.shared.press(.home)
        XCUIDevice.shared.system.open(url)
        // Safari is asked first: on an iPad the boppin app stays in front after Home, beside Safari. Its first launch on a
        // simulator just booted took over 10 s.
        let safariTookIt = safari.wait(for: .runningForeground, timeout: 30)
        let handOff: ClaimedLinkHandOff = safariTookIt || !app.wait(for: .runningForeground, timeout: 5) ? .handedDirectly : .throughTheAssociation
        if handOff == .handedDirectly {
            safari.terminate()
            // Relaunches the boppin app with the link: a test that needs what it saved launches it with
            // `BOPPIN_KEEPS_SAVED_MUSIC_APP=YES`.
            app.open(url)
            XCTAssertTrue(app.wait(for: .runningForeground, timeout: 15), "the boppin app didn't open \(url) handed to it")
        }
        let said = handOff == .throughTheAssociation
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
}
