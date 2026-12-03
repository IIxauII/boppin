import UIKit
import XCTest

/// The boppin app's screens, for the iOS Screens workflow to compare with the
/// references `references.txt` names. A screen added to the app gets a `capture` here.
final class ScreensTests: XCTestCase {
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
        XCTAssertTrue(refusal.waitForExistence(timeout: 10), "no refusal under the Paste box")
        capture("paste-box-refusal")
    }

    @MainActor func testTheMakersBopPage() {
        let app = paste("bop/v1/bops/new-song")
        XCTAssertTrue(app.staticTexts["Never Gonna Give You Up"].waitForExistence(timeout: 10), "no Bop page")
        XCTAssertTrue(app.buttons["Copy link"].exists, "no Copy on the Bop page")
        capture("bop-page-maker")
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
        box.tap()
        let pasteItem = app.menuItems["Paste"]
        if pasteItem.waitForExistence(timeout: 5) {
            pasteItem.tap()
        } else {
            // Typing is the fallback only: a change that brings two letters at once counts as a paste, and bops part of the link.
            XCTContext.runActivity(named: "No edit menu: typing the link") { _ in box.typeText("\(link)\n") }
        }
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
