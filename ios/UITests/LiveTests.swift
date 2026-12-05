import XCTest

/// The live test (#53): app → boppin.de → app, for real, before a store release. The iOS live workflow builds the
/// boppin app against boppin.de and runs only this class; every other run skips it, its app talking to the stand-in.
/// "Blade Runner Blues" by Vangelis, the song of the store listing, so after its first run boppin.de knows it and the
/// test proves the way there and back, not the music apps' answers.
final class LiveTests: XCTestCase {
    /// Deezer's page for the song: Deezer's public search answered 691099 for "Blade Runner Blues" by Vangelis.
    private let song = URL(string: "https://www.deezer.com/track/691099")!
    /// boppin.de looks the song up in every music app before it answers, and a simulator just booted is slow.
    private let answered: TimeInterval = 60

    override func setUpWithError() throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["LIVE"] == "YES", "the iOS live workflow alone runs the live test")
        continueAfterFailure = false
    }

    /// Share the song's page from Safari to the Share entry, copy the short link boppin.de made from the Second share
    /// sheet, open it as a Claimed link, and see the song's Bop page in the boppin app.
    @MainActor func testBladeRunnerBluesSharedToTheShareEntryOpensItsBopPageInTheApp() throws {
        let app = XCUIApplication()
        app.launch()
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        defer {
            safari.terminate()
            XCUIDevice.shared.press(.home)
        }

        let entry = openSafarisShareSheet(on: song, in: safari)
        look("first-sheet")
        XCTAssertTrue(entry.exists, "boppin isn't in Safari's share sheet")
        tapTheShareEntry(entry, in: safari)
        let secondSheet = secondShareSheet(in: safari)
        let made = secondSheet.waitForExistence(timeout: answered)
        look("second-sheet")
        XCTAssertTrue(made, "no Second share sheet with a short link from boppin.de")

        // The sheet shows only the short link's host, so it is copied with the sheet's own Copy and read back from the
        // Paste box, where a person would paste it.
        let copy = safari.descendants(matching: .any).matching(NSPredicate(format: "label == 'Copy'")).firstMatch
        XCTAssertTrue(copy.waitForExistence(timeout: 5), "no Copy in the Second share sheet")
        copy.tap()
        XCTAssertTrue(secondSheet.waitForNonExistence(timeout: 10), "Copy didn't close the Second share sheet")
        safari.terminate()
        app.activate()
        let box = pasteIntoThePasteBox(of: app)
        let pasted = box.value as? String ?? ""
        look("short-link-pasted")
        let shortLink = try XCTUnwrap(Self.shortLink(in: pasted), "no boppin.de short link copied, but \"\(pasted)\"")
        XCTContext.runActivity(named: "boppin.de made \(shortLink.absoluteString)") { _ in }

        app.terminate()
        openClaimedLink(shortLink, in: app)
        let title = app.staticTexts["Blade Runner Blues"]
        let shown = title.waitForExistence(timeout: answered)
        look("bop-page")
        XCTAssertTrue(shown, "\(shortLink.absoluteString) didn't open the song's Bop page in the boppin app")
        XCTAssertTrue(app.staticTexts["Vangelis"].exists, "the Bop page doesn't name Vangelis")
    }

    /// The first `https://<host>/s/<id>` in what was copied.
    private static func shortLink(in text: String) -> URL? {
        guard let found = text.range(of: #"https://[^\s/]+/s/[A-Za-z0-9_-]+"#, options: .regularExpression) else { return nil }
        return URL(string: String(text[found]))
    }

    /// The screen, attached to the test and written to the folder the workflow names in `SCREENS_DIR`, to be looked at
    /// when the test fails: the system's sheets and boppin.de's answers are never compared.
    @MainActor private func look(_ step: String) {
        let shot = XCUIScreen.main.screenshot()
        let attachment = XCTAttachment(screenshot: shot)
        attachment.name = "live-\(step)"
        attachment.lifetime = .keepAlways
        add(attachment)
        if let folder = ProcessInfo.processInfo.environment["SCREENS_DIR"] {
            let file = URL(fileURLWithPath: folder).appendingPathComponent("live-\(step).png")
            XCTAssertNoThrow(try shot.pngRepresentation.write(to: file), "couldn't write \(file.path)")
        }
    }
}
