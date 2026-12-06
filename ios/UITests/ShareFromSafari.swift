import XCTest

extension XCUIApplication {
    @MainActor static var safari: XCUIApplication { XCUIApplication(bundleIdentifier: "com.apple.mobilesafari") }
}

/// Sharing a page from Safari to the Share entry, as a person does: the Screens test shares the stand-in's address, the
/// live test a real song's page.
extension XCTestCase {
    /// Runs `steps` with Safari, after opening the boppin app once so the share sheet lists its Share entry; then
    /// terminates the boppin app and Safari and goes home, even when a step failed halfway: launched from Safari, the
    /// next test's app would show a back link to it in the status bar.
    @MainActor func withSafari(_ steps: (XCUIApplication) throws -> Void) rethrows {
        let app = XCUIApplication()
        app.launch()
        let safari = XCUIApplication.safari
        defer {
            app.terminate()
            safari.terminate()
            XCUIDevice.shared.press(.home)
        }
        try steps(safari)
    }

    /// Whether Safari, opened from the boppin app, has launched: it reads as running in front well before, and the boppin
    /// app brought back meanwhile timed out launching. Safari's first launch on a simulator just booted took 98 s on the
    /// runner. Asking for one of its elements waits for it to answer.
    @MainActor func safariOpened(_ safari: XCUIApplication, timeout: TimeInterval) -> Bool {
        safari.wait(for: .runningForeground, timeout: timeout) && safari.buttons.firstMatch.waitForExistence(timeout: timeout)
    }

    /// Launches Safari once on `page` and waits for it, never failing: the first launch on a simulator just booted is
    /// the slow one, and a test that leaves for Safari then finds it warm.
    @MainActor func warmUpSafari(on page: URL) {
        let safari = XCUIApplication.safari
        XCUIDevice.shared.system.open(page)
        _ = safariOpened(safari, timeout: 180)
        safari.terminate()
        XCUIDevice.shared.press(.home)
    }

    /// Opens `page` in Safari, then Safari's share sheet, and gives back boppin's Share entry in it, waited for but not
    /// asserted, so the caller can take the sheet before it fails.
    @MainActor func openSafarisShareSheet(on page: URL, in safari: XCUIApplication) -> XCUIElement {
        safari.launch()
        safari.open(page)
        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 30), "Safari didn't open the page")
        // Until a slow page loads, Safari's start page shows a card to resume browsing, whose own Not Now goes with it
        // and would be tapped as it goes.
        _ = safari.cells["resumeBrowsingItemIdentifierContent"].waitForNonExistence(timeout: 20)
        // Safari's first launch on a simulator covers the page with sheets of what's new, and on iOS 26 with a tip
        // over the toolbar whose dismiss region takes the next tap; a later launch shows neither.
        for _ in 1...4 {
            let firstLaunch = [safari.buttons["Continue"], safari.buttons["Not Now"], safari.buttons["xmark.circle.fill"]]
            guard let button = firstLaunch.first(where: { $0.waitForExistence(timeout: 3) }) else { break }
            button.tap()
        }

        let share = safari.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'share' OR identifier CONTAINS[c] 'share'")).firstMatch
        // Safari keeps Share behind More where the toolbar is short of room.
        let more = safari.buttons["MoreMenuButton"]
        for _ in 1...2 where !share.waitForExistence(timeout: 10) && more.exists {
            more.tap()
        }
        XCTAssertTrue(share.waitForExistence(timeout: 10), "no Share in Safari")
        share.tap()

        let entry = safari.descendants(matching: .any).matching(Self.boppinInTheSheet).firstMatch
        _ = entry.waitForExistence(timeout: 15)
        return entry
    }

    /// Taps boppin's Share entry in Safari's share sheet. A new Share entry goes at the end of the row of apps, off a
    /// small screen.
    @MainActor func tapTheShareEntry(_ entry: XCUIElement, in safari: XCUIApplication) {
        let row = safari.collectionViews.containing(Self.boppinInTheSheet).firstMatch
        for _ in 1...4 where !entry.isHittable && row.exists {
            row.swipeLeft()
        }
        entry.tap()
        // On iOS 26 a tap while the sheet still drew its apps' icons was lost, the sheet left as it was: tapped again
        // when the Share entry shows neither "bopping" nor the Second share sheet, and the entry is still uncovered. On
        // the iPad the Share entry, open over the entry, didn't show either within 10 s, and a tap on the covered entry
        // fails the test. Its hittability isn't waited for: asked as the sheet goes, it fails the test too.
        let opened = safari.descendants(matching: .any).matching(NSPredicate(format: "label == 'bopping' OR label CONTAINS 'boppin.de'")).firstMatch
        if !opened.waitForExistence(timeout: 10) && entry.exists && entry.isHittable {
            entry.tap()
        }
    }

    /// The Second share sheet: only it shows boppin.de, as the host of the short link it holds. The first shows the
    /// shared page's.
    @MainActor func secondShareSheet(in safari: XCUIApplication) -> XCUIElement {
        safari.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'boppin.de'")).firstMatch
    }

    private static var boppinInTheSheet: NSPredicate { NSPredicate(format: "label == 'boppin'") }
}
