import UIKit
import XCTest

/// The boppin app's screens, for the iOS Screens workflow to compare with the
/// references `references.txt` names. A screen added to the app gets a `capture` here.
final class ScreensTests: XCTestCase {
    /// How long a pasted link waits for its answer: the first request from a simulator just booted
    /// has taken over 10 s on GitHub's runners.
    private let answered: TimeInterval = 30

    @MainActor func testThePasteBoxEmpty() {
        let app = XCUIApplication()
        app.launch()
        let wordmark = app.descendants(matching: .any).matching(NSPredicate(format: "label == 'boppin'")).firstMatch
        XCTAssertTrue(wordmark.waitForExistence(timeout: 10), "no wordmark on the launch screen")
        capture("paste-box")
    }

    @MainActor func testARefusalUnderThePasteBox() {
        let app = paste("paste/v1/bops/not-a-source-music-app")
        let refusal = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Tidal links'")).firstMatch
        XCTAssertTrue(refusal.waitForExistence(timeout: answered), "no refusal under the Paste box")
        capture("paste-box-refusal")
    }

    @MainActor func testTheMakersBopPage() {
        let app = paste("bop/v1/bops/new-song")
        XCTAssertTrue(app.staticTexts["Never Gonna Give You Up"].waitForExistence(timeout: answered), "no Bop page")
        XCTAssertTrue(app.buttons["Copy link"].exists, "no Copy on the Bop page")
        capture("bop-page-maker")
    }

    /// Typed words get Suggestions, and picking one lands on the Maker's Bop page. The words name the stand-in's
    /// saved answer for `POST /api/v1/suggestions`; a bare host and path is words to the boppin app.
    @MainActor func testThePasteBoxWithSuggestions() {
        let app = XCUIApplication()
        app.launch()
        let box = app.textFields.firstMatch
        XCTAssertTrue(box.waitForExistence(timeout: 10), "no Paste box")
        box.tap()
        box.typeText("stand-in.test/paste/v1/suggestions/words")
        let suggestion = app.buttons.matching(NSPredicate(format: "label CONTAINS 'The Weeknd'")).firstMatch
        XCTAssertTrue(suggestion.waitForExistence(timeout: answered), "no Suggestions under the Paste box")
        let keyboard = app.keyboards.firstMatch
        XCTAssertTrue(keyboard.exists, "no keyboard over the Paste box")
        print("DIAG-BEGIN\n\(app.debugDescription)\nDIAG-END")
        XCTAssertLessThanOrEqual(app.scrollViews.firstMatch.frame.maxY, keyboard.frame.minY, "the keyboard covers Suggestions")
        capture("paste-box-suggestions")
        suggestion.tap()
        XCTAssertTrue(app.buttons["Copy link"].waitForExistence(timeout: answered), "picking a Suggestion didn't land on the Bop page")
    }

    /// Pastes into the Paste box a link that names the stand-in's saved answer for `POST /api/v1/bops`
    /// (`../tools/stand-in/`), with the edit menu's Paste, as a person does.
    @MainActor private func paste(_ answer: String) -> XCUIApplication {
        let link = "https://stand-in.test/\(answer)"
        let app = XCUIApplication()
        app.launch()
        let box = app.textFields.firstMatch
        XCTAssertTrue(box.waitForExistence(timeout: 10), "no Paste box")
        UIPasteboard.general.string = link
        box.tap()
        let pasteItem = app.menuItems["Paste"]
        // Typed in place of a paste, the link would arrive in pieces and bop the first piece. On a
        // simulator just booted, a tap can land too late after the one before it to open the menu,
        // so the tap is tried again.
        for _ in 1...3 where !pasteItem.exists {
            box.tap()
            _ = pasteItem.waitForExistence(timeout: 5)
        }
        XCTAssertTrue(pasteItem.exists, "no edit menu with Paste on the Paste box")
        pasteItem.tap()
        return app
    }

    /// Proves the run's plumbing: a screen that reads the API reads the saved answers from here.
    func testTheStandInServesTheSavedAnswers() async throws {
        let standIn = try XCTUnwrap(ProcessInfo.processInfo.environment["STAND_IN"], "the workflow passes TEST_RUNNER_STAND_IN")
        let (data, response) = try await URLSession.shared.data(from: XCTUnwrap(URL(string: "\(standIn)/api/v1/music-apps")))
        XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, 200)
        let answer = try JSONSerialization.jsonObject(with: data) as? [String: Any]
        XCTAssertNotNil(answer?["musicApps"] as? [Any], "not the saved music apps answer")
    }

    /// Takes the screen, named `ios-<screen>-<theme>.png` as the screenshots branch names an app's
    /// pictures. The workflow runs every test once light and once dark and names the pass in `THEME`.
    /// Written to `SCREENS_DIR` when the run names one, and attached to the test either way.
    @MainActor private func capture(_ screen: String) {
        let environment = ProcessInfo.processInfo.environment
        let shot = XCUIScreen.main.screenshot()
        let name = "ios-\(screen)-\(environment["THEME"] ?? "light")"
        let attachment = XCTAttachment(screenshot: shot)
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
        if let folder = environment["SCREENS_DIR"] {
            let file = URL(fileURLWithPath: folder).appendingPathComponent("\(name).png")
            XCTAssertNoThrow(try shot.pngRepresentation.write(to: file), "couldn't write \(file.path)")
        }
    }
}
