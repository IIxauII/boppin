import XCTest

extension XCUIApplication {
    @MainActor static var safari: XCUIApplication { XCUIApplication(bundleIdentifier: "com.apple.mobilesafari") }

    /// Safari reads as running in front well before it has launched, and the boppin app brought back meanwhile timed
    /// out launching, so one of Safari's elements is waited for too.
    @MainActor func hasLaunched(within timeout: TimeInterval) -> Bool {
        wait(for: .runningForeground, timeout: timeout) && buttons.firstMatch.waitForExistence(timeout: timeout)
    }

    /// Safari's first launch on a simulator just booted took 98 s on the runner.
    @MainActor static func warmUpSafari(on page: URL) {
        XCUIDevice.shared.system.open(page)
        _ = safari.hasLaunched(within: 180)
        safari.terminate()
        XCUIDevice.shared.press(.home)
    }
}

extension XCTestCase {
    @MainActor func withSafari(_ steps: (XCUIApplication) throws -> Void) rethrows {
        let app = XCUIApplication()
        // The share sheet lists the Share entry only once the boppin app has been opened.
        app.launch()
        let safari = XCUIApplication.safari
        // Launched from Safari, the next test's app would show a back link to it in the status bar.
        defer {
            app.terminate()
            safari.terminate()
            XCUIDevice.shared.press(.home)
        }
        try steps(safari)
    }

    /// The entry is waited for but not asserted, so the caller can take the sheet before it fails.
    @MainActor func openSafarisShareSheet(on page: URL, in safari: XCUIApplication) -> XCUIElement {
        showSafarisShareSheet(on: page, in: safari)
        let entry = safari.descendants(matching: .any).matching(Self.boppinInTheSheet).firstMatch
        _ = entry.waitForExistence(timeout: 15)
        return entry
    }

    @MainActor func openSafarisActionList(on page: URL, in safari: XCUIApplication, showing title: String)
        -> XCUIElement
    {
        showSafarisShareSheet(on: page, in: safari)
        let action = safari.descendants(matching: .any).matching(NSPredicate(format: "label == %@", title)).firstMatch
        // iOS puts a new app's action at the end of the list, behind View More (#235).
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
        // Until a slow page loads, Safari's start page shows a card whose own Not Now would be tapped below as it goes.
        _ = safari.cells["resumeBrowsingItemIdentifierContent"].waitForNonExistence(timeout: 20)
        dismissSafarisFirstLaunch(in: safari)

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

    /// Safari's first launch on a simulator covers the page with sheets of what's new, and on iOS 26 with a tip over the
    /// toolbar whose dismiss region takes the next tap.
    @MainActor func dismissSafarisFirstLaunch(in safari: XCUIApplication) {
        for _ in 1...4 {
            let firstLaunch = [
                safari.buttons["Continue"], safari.buttons["Not Now"], safari.buttons["xmark.circle.fill"],
            ]
            guard let button = firstLaunch.first(where: { $0.waitForExistence(timeout: 3) }) else { break }
            button.tap()
        }
    }

    /// iOS puts a new Share entry at the end of the row of apps, off a small screen.
    @MainActor func tapTheShareEntry(_ entry: XCUIElement, in safari: XCUIApplication) {
        let row = safari.collectionViews.containing(Self.boppinInTheSheet).firstMatch
        for _ in 1...4 where !entry.isHittable && row.exists {
            row.swipeLeft()
        }
        tapUntilTheCardShows(entry, in: safari)
    }

    @MainActor func tapTheAction(_ action: XCUIElement, in safari: XCUIApplication) {
        tapUntilTheCardShows(action, in: safari)
    }

    /// The second tap is for the lost one `tapUntilTheCardShows` tells of.
    @MainActor func tapTheOpeningAction(_ action: XCUIElement, opening app: XCUIApplication) {
        action.tap()
        if !app.wait(for: .runningForeground, timeout: 10) && action.exists && action.isHittable {
            action.tap()
        }
    }

    /// On iOS 26 a tap while the sheet still drew its apps' icons was lost.
    @MainActor private func tapUntilTheCardShows(_ entry: XCUIElement, in safari: XCUIApplication) {
        entry.tap()
        let opened = safari.descendants(matching: .any).matching(
            NSPredicate(format: "identifier == %@ OR label CONTAINS 'boppin.de'", waitingShareCardClose)
        ).firstMatch
        // On the iPad the open Share card took over 10 s to be found, and a tap on the entry it covers fails the test,
        // as does waiting for the entry to be hittable while the sheet goes.
        if !opened.waitForExistence(timeout: 10) && entry.exists && entry.isHittable {
            entry.tap()
        }
    }

    @MainActor func waitingShareCard(in app: XCUIApplication) -> XCUIElement {
        app.buttons[waitingShareCardClose]
    }

    /// Only the Second share sheet shows boppin.de, the short link's host: the first shows the shared page's.
    @MainActor func secondShareSheet(in safari: XCUIApplication) -> XCUIElement {
        safari.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'boppin.de'")).firstMatch
    }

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

    /// No screen of boppin's own writes title and artist on one line, so only a share sheet's header matches.
    @MainActor func shareSheetHeader(naming song: String, in app: XCUIApplication) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", song)).firstMatch
    }

    private var waitingShareCardClose: String { "share-card-waiting-close" }

    private static var boppinInTheSheet: NSPredicate { NSPredicate(format: "label == 'boppin'") }
}
