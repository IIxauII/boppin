import XCTest

/// The boppin app's screens, for the iOS Screens workflow to compare with the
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

    /// Takes the screen, named `ios-<screen>-<theme>.png` as the screenshots branch names an app's
    /// pictures. The workflow runs every test once light and once dark, setting the simulator's
    /// appearance before each pass and naming it in `THEME`: `XCUIDevice.shared.appearance` set from a
    /// test left the app light on iOS 27.2. Written to `SCREENS_DIR` when the run names one, and
    /// attached to the test either way.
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
