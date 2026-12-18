import XCTest

/// The live test (#53): app → boppin.de → app, for real. The iOS Live Test workflow builds the
/// boppin app against boppin.de and runs only this class; every other run skips it, its app talking to the stand-in.
/// "Blade Runner Blues" by Vangelis, the song of the store listing, so after its first run boppin.de knows it and the
/// test proves the way there and back, not the music apps' answers.
final class LiveTests: XCTestCase {
    /// Deezer's page for the song: Deezer's public search answered 691099 for "Blade Runner Blues" by Vangelis.
    private let song = URL(string: "https://www.deezer.com/track/691099")!
    /// boppin.de asks every music app about the song before it answers, and a simulator just booted is slow.
    private let answered: TimeInterval = 60

    override func setUpWithError() throws {
        try XCTSkipUnless(
            ProcessInfo.processInfo.environment["LIVE"] == "YES", "the iOS Live Test workflow alone runs the live test")
        continueAfterFailure = false
    }

    /// Share the song's page from Safari to the Share entry, copy the short link boppin.de made from the Second share
    /// sheet, open it as a Claimed link, and see the song's Bop page in the boppin app.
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

            // The sheet shows only the short link's host, so it is copied with the sheet's own Copy and read back from
            // Safari's address field. Not from the Paste box: a link pasted there bops at once and the box goes.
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

    /// Pastes the clipboard into Safari's address field with the edit menu's Paste, which goes nowhere, unlike Paste and
    /// Go, and gives back the field's text. Out of editing, the field shows only the host, as a button.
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

    /// The first `https://<host>/s/<id>` in what was copied.
    private static func shortLink(in text: String) -> URL? {
        guard let found = text.range(of: #"https://[^\s/]+/s/[A-Za-z0-9_-]+"#, options: .regularExpression) else {
            return nil
        }
        return URL(string: String(text[found]))
    }

    /// Takes the screen at a step, to be looked at when the test fails: the system's sheets and boppin.de's answers are
    /// never compared.
    @MainActor private func lookAt(_ step: String) {
        keepScreen("live-\(step)", in: "SCREENS_DIR")
    }
}
