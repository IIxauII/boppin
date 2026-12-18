import XCTest

final class LiveTests: XCTestCase {
    /// "Blade Runner Blues" by Vangelis, always the same song: boppin.de knows it after the first run, so the test
    /// proves the way there and back, not the music apps' answers.
    private let song = URL(string: "https://www.deezer.com/track/691099")!
    /// boppin.de asks every music app about the song before it answers, and a simulator just booted is slow.
    private let answered: TimeInterval = 60

    override func setUpWithError() throws {
        try XCTSkipUnless(
            ProcessInfo.processInfo.environment["LIVE"] == "YES", "the iOS Live Test workflow alone runs the live test")
        continueAfterFailure = false
    }

    @MainActor func testBladeRunnerBluesSharedToTheShareEntryOpensItsBopPageInTheApp() throws {
        let app = XCUIApplication()
        var shortLink: URL?
        try withSafari { safari in
            let entry = openSafarisShareSheet(on: song, in: safari)
            lookAt("first-sheet")
            XCTAssertTrue(entry.exists, "boppin isn't in Safari's share sheet")
            tapTheShareEntry(entry, in: safari)
            let secondSheet = secondShareSheet(in: safari)
            let made = secondSheet.waitForExistence(timeout: answered)
            lookAt("second-sheet")
            XCTAssertTrue(made, "no Second share sheet with a short link from boppin.de")

            // The sheet shows only the short link's host, so the link is copied and read back from Safari's address
            // field, not from the Paste box, where a pasted link bops at once and the box goes.
            let copy = safari.descendants(matching: .any).matching(NSPredicate(format: "label == 'Copy'")).firstMatch
            XCTAssertTrue(copy.waitForExistence(timeout: 5), "no Copy in the Second share sheet")
            copy.tap()
            XCTAssertTrue(secondSheet.waitForNonExistence(timeout: 10), "Copy didn't close the Second share sheet")
            let pasted = pasteIntoTheAddressField(of: safari)
            lookAt("short-link-pasted")
            shortLink = try XCTUnwrap(Self.shortLink(in: pasted), "no boppin.de short link copied, but \"\(pasted)\"")
        }
        let made = try XCTUnwrap(shortLink)
        XCTContext.runActivity(named: "boppin.de made \(made.absoluteString)") { _ in }

        app.launch()
        openClaimedLink(made, in: app)
        let shown = app.staticTexts["Blade Runner Blues"].waitForExistence(timeout: answered)
        lookAt("bop-page")
        XCTAssertTrue(shown, "\(made.absoluteString) didn't open the song's Bop page in the boppin app")
        XCTAssertTrue(app.staticTexts["Vangelis"].exists, "the Bop page doesn't name Vangelis")
    }

    /// The edit menu's Paste goes nowhere, unlike Paste and Go; out of editing, the field shows only the host, as a
    /// button.
    @MainActor private func pasteIntoTheAddressField(of safari: XCUIApplication) -> String {
        let field = safari.textFields.matching(NSPredicate(format: "identifier == 'URL' OR label == 'Address'"))
            .firstMatch
        let bar = safari.descendants(matching: .any).matching(
            NSPredicate(format: "identifier IN {'TabBarItemTitle', 'URL'} OR label == 'Address'")
        ).firstMatch
        for _ in 1...2 where !field.waitForExistence(timeout: 3) && bar.exists {
            bar.tap()
        }
        XCTAssertTrue(field.waitForExistence(timeout: 5), "no address field in Safari")
        let pasteItem = safari.menuItems["Paste"]
        // The field opens with its address selected; a tap on the selection opens the edit menu.
        for _ in 1...3 where !pasteItem.exists {
            field.tap()
            _ = pasteItem.waitForExistence(timeout: 3)
        }
        XCTAssertTrue(pasteItem.exists, "no edit menu with Paste on Safari's address field")
        pasteItem.tap()
        return field.value as? String ?? ""
    }

    private static func shortLink(in text: String) -> URL? {
        guard let found = text.range(of: #"https://[^\s/]+/s/[A-Za-z0-9_-]+"#, options: .regularExpression) else {
            return nil
        }
        return URL(string: String(text[found]))
    }

    @MainActor private func lookAt(_ step: String) {
        keepScreen("live-\(step)", in: "SCREENS_DIR")
    }
}
