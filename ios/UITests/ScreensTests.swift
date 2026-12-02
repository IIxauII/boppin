import XCTest

/// The boppin app's screens, each light and dark, for the iOS Screens workflow to compare with the
/// references `references.txt` names. A screen added to the app gets a `capture` here.
final class ScreensTests: XCTestCase {
    @MainActor func testTheLaunchScreen() {
        let app = XCUIApplication()
        app.launch()
        let wordmark = app.descendants(matching: .any).matching(NSPredicate(format: "label == 'boppin'")).firstMatch
        XCTAssertTrue(wordmark.waitForExistence(timeout: 10), "no wordmark on the launch screen")
        capture("launch")
    }

    /// Proves the run's plumbing: a screen that reads the API reads the saved answers from here.
    func testTheStandInServesTheSavedAnswers() async throws {
        let standIn = try XCTUnwrap(ProcessInfo.processInfo.environment["STAND_IN"], "the workflow passes TEST_RUNNER_STAND_IN")
        let (data, response) = try await URLSession.shared.data(from: XCTUnwrap(URL(string: "\(standIn)/api/v1/music-apps")))
        XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, 200)
        let answer = try JSONSerialization.jsonObject(with: data) as? [String: Any]
        XCTAssertNotNil(answer?["musicApps"] as? [Any], "not the saved music apps answer")
    }

    /// Takes the screen as it is in light and in dark, named `ios-<screen>-<light|dark>.png` as the
    /// screenshots branch names an app's pictures. Written to `SCREENS_DIR` when the run names one
    /// (`TEST_RUNNER_SCREENS_DIR`), and attached to the test either way.
    @MainActor private func capture(_ screen: String) {
        for (appearance, theme) in [(XCUIDevice.Appearance.light, "light"), (.dark, "dark")] {
            XCUIDevice.shared.appearance = appearance
            // The switch fades over a moment; a picture taken during it would differ run to run.
            Thread.sleep(forTimeInterval: 1.5)
            let shot = XCUIScreen.main.screenshot()
            let name = "ios-\(screen)-\(theme)"
            let attachment = XCTAttachment(screenshot: shot)
            attachment.name = name
            attachment.lifetime = .keepAlways
            add(attachment)
            if let folder = ProcessInfo.processInfo.environment["SCREENS_DIR"] {
                let file = URL(fileURLWithPath: folder).appendingPathComponent("\(name).png")
                XCTAssertNoThrow(try shot.pngRepresentation.write(to: file), "couldn't write \(file.path)")
            }
        }
        XCUIDevice.shared.appearance = .light
    }
}
