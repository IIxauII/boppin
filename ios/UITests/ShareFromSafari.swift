import XCTest

extension XCUIApplication {
    @MainActor static var safari: XCUIApplication { XCUIApplication(bundleIdentifier: "com.apple.mobilesafari") }

    /// Whether this app, Safari opened from the boppin app, has launched: it reads as running in front well before, and
    /// the boppin app brought back meanwhile timed out launching. Safari's first launch on a simulator just booted took
    /// 98 s on the runner. Asking for one of its elements waits for it to answer.
    @MainActor func hasLaunched(within timeout: TimeInterval) -> Bool {
        wait(for: .runningForeground, timeout: timeout) && buttons.firstMatch.waitForExistence(timeout: timeout)
    }

    /// Launches Safari once on `page` and waits for it, never failing: the first launch on a simulator just booted is
    /// the slow one, and a test that leaves for Safari then finds it warm.
    @MainActor static func warmUpSafari(on page: URL) {
        XCUIDevice.shared.system.open(page)
        _ = safari.hasLaunched(within: 180)
        safari.terminate()
        XCUIDevice.shared.press(.home)
    }
}

/// Sharing a page from Safari to the Share entry, Share boppin link or Open in boppin, as a person does: the Screens
/// tests share the stand-in's address, the live test a real song's page.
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

    /// Opens `page` in Safari, then Safari's share sheet, and gives back boppin's Share entry in it, waited for but not
    /// asserted, so the caller can take the sheet before it fails.
    @MainActor func openSafarisShareSheet(on page: URL, in safari: XCUIApplication) -> XCUIElement {
        showSafarisShareSheet(on: page, in: safari)
        let entry = safari.descendants(matching: .any).matching(Self.boppinInTheSheet).firstMatch
        _ = entry.waitForExistence(timeout: 15)
        return entry
    }

    /// Opens `page` in Safari, then Safari's share sheet and its whole list of actions, and gives back the action titled
    /// `title` scrolled to, waited for but not asserted. An action of a new app goes at the end of the list, behind View
    /// More, switched on from the install (#235).
    @MainActor func openSafarisActionList(on page: URL, in safari: XCUIApplication, showing title: String)
        -> XCUIElement
    {
        showSafarisShareSheet(on: page, in: safari)
        let action = safari.descendants(matching: .any).matching(NSPredicate(format: "label == %@", title)).firstMatch
        // The half-height sheet shows three actions and View More; the rest are in the list behind it.
        let viewMore = safari.descendants(matching: .any).matching(NSPredicate(format: "label == 'View More'"))
            .firstMatch
        if viewMore.waitForExistence(timeout: 15) {
            viewMore.tap()
        }
        for _ in 1...8 where !(action.waitForExistence(timeout: 2) && action.isHittable) {
            let from = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.8))
            let to = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3))
            from.press(forDuration: 0.05, thenDragTo: to)
        }
        return action
    }

    @MainActor private func showSafarisShareSheet(on page: URL, in safari: XCUIApplication) {
        safari.launch()
        safari.open(page)
        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 30), "Safari didn't open the page")
        // Until a slow page loads, Safari's start page shows a card to resume browsing, whose own Not Now goes with it
        // and would be tapped as it goes.
        _ = safari.cells["resumeBrowsingItemIdentifierContent"].waitForNonExistence(timeout: 20)
        // Safari's first launch on a simulator covers the page with sheets of what's new, and on iOS 26 with a tip
        // over the toolbar whose dismiss region takes the next tap; a later launch shows neither.
        for _ in 1...4 {
            let firstLaunch = [
                safari.buttons["Continue"], safari.buttons["Not Now"], safari.buttons["xmark.circle.fill"],
            ]
            guard let button = firstLaunch.first(where: { $0.waitForExistence(timeout: 3) }) else { break }
            button.tap()
        }

        let share = safari.buttons.matching(
            NSPredicate(format: "label CONTAINS[c] 'share' OR identifier CONTAINS[c] 'share'")
        ).firstMatch
        // Safari keeps Share behind More where the toolbar is short of room.
        let more = safari.buttons["MoreMenuButton"]
        for _ in 1...2 where !share.waitForExistence(timeout: 10) && more.exists {
            more.tap()
        }
        XCTAssertTrue(share.waitForExistence(timeout: 10), "no Share in Safari")
        share.tap()
    }

    /// Taps boppin's Share entry in Safari's share sheet. A new Share entry goes at the end of the row of apps, off a
    /// small screen.
    @MainActor func tapTheShareEntry(_ entry: XCUIElement, in safari: XCUIApplication) {
        let row = safari.collectionViews.containing(Self.boppinInTheSheet).firstMatch
        for _ in 1...4 where !entry.isHittable && row.exists {
            row.swipeLeft()
        }
        tapUntilTheCardShows(entry, in: safari)
    }

    /// Taps an action found by `openSafarisActionList`, which shows the Share card as the Share entry does.
    @MainActor func tapTheAction(_ action: XCUIElement, in safari: XCUIApplication) {
        tapUntilTheCardShows(action, in: safari)
    }

    /// Taps Open in boppin, found by `openSafarisActionList`, which shows no card: tapped again, for the lost tap
    /// `tapUntilTheCardShows` tells of, when the boppin app isn't in front within 10 s and the action is still uncovered.
    @MainActor func tapTheOpeningAction(_ action: XCUIElement, opening app: XCUIApplication) {
        action.tap()
        if !app.wait(for: .runningForeground, timeout: 10) && action.exists && action.isHittable {
            action.tap()
        }
    }

    /// On iOS 26 a tap while the sheet still drew its apps' icons was lost, the sheet left as it was: tapped again when
    /// the entry shows neither the waiting Share card's ✕ nor the Second share sheet, and the entry is still uncovered. On the iPad the
    /// Share entry, open over the entry, didn't show either within 10 s, and a tap on the covered entry fails the test.
    /// Its hittability isn't waited for: asked as the sheet goes, it fails the test too.
    @MainActor private func tapUntilTheCardShows(_ entry: XCUIElement, in safari: XCUIApplication) {
        entry.tap()
        let opened = safari.descendants(matching: .any).matching(
            NSPredicate(format: "identifier == %@ OR label CONTAINS 'boppin.de'", waitingShareCardClose)
        ).firstMatch
        if !opened.waitForExistence(timeout: 10) && entry.exists && entry.isHittable {
            entry.tap()
        }
    }

    /// The waiting Share card's ✕, which the card's view names for UI tests: its label, Close, is also the refused
    /// card's Close and the share sheet's own ✕.
    @MainActor func waitingShareCard(in app: XCUIApplication) -> XCUIElement {
        app.buttons[waitingShareCardClose]
    }

    /// The Second share sheet: only it shows boppin.de, as the host of the short link it holds. The first shows the
    /// shared page's.
    @MainActor func secondShareSheet(in safari: XCUIApplication) -> XCUIElement {
        safari.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'boppin.de'")).firstMatch
    }

    /// The Second share sheet up within `wait`, its header naming `song` ("title – artist"), and no waiting Share card
    /// left under it.
    @MainActor func expectTheSecondShareSheet(
        naming song: String, within wait: TimeInterval, in safari: XCUIApplication
    ) {
        XCTAssertTrue(
            secondShareSheet(in: safari).waitForExistence(timeout: wait), "no Second share sheet with the short link")
        XCTAssertTrue(
            shareSheetHeader(naming: song, in: safari).waitForExistence(timeout: 5),
            "the Second share sheet's header doesn't name \(song)")
        XCTAssertFalse(
            waitingShareCard(in: safari).exists, "the waiting Share card stands under the Second share sheet")
    }

    /// A share sheet's header naming `song` ("title – artist"), the Bop page's or the Second share sheet's: no screen
    /// of boppin's own writes the two on one line.
    @MainActor func shareSheetHeader(naming song: String, in app: XCUIApplication) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", song)).firstMatch
    }

    private var waitingShareCardClose: String { "share-card-waiting-close" }

    private static var boppinInTheSheet: NSPredicate { NSPredicate(format: "label == 'boppin'") }
}
