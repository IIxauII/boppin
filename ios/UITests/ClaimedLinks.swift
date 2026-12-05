import XCTest

/// How a UI test's Claimed link reached the boppin app.
enum ClaimedLinkHandOff {
    /// As a tapped link does: iOS found the boppin app through its association with boppin.de.
    case throughTheAssociation
    /// The association didn't hold and Safari opened the link, so it was handed to the boppin app directly.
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
        // Out of the front first, or the boppin app would seem to have taken the link before it was opened.
        let gone = XCTNSPredicateExpectation(predicate: NSPredicate(format: "state != %ld", Int(XCUIApplication.State.runningForeground.rawValue)), object: app)
        XCTAssertEqual(XCTWaiter().wait(for: [gone], timeout: 10), .completed, "the boppin app stayed in front after Home")
        XCUIDevice.shared.system.open(url)
        var handOff: ClaimedLinkHandOff?
        for _ in 1...15 where handOff == nil {
            if app.wait(for: .runningForeground, timeout: 1) {
                handOff = .throughTheAssociation
            } else if safari.state == .runningForeground {
                handOff = .handedDirectly
            }
        }
        if handOff != .throughTheAssociation {
            safari.terminate()
            app.open(url)
            XCTAssertTrue(app.wait(for: .runningForeground, timeout: 15), "the boppin app didn't open \(url) handed to it")
            handOff = .handedDirectly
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
        return handOff ?? .handedDirectly
    }
}
