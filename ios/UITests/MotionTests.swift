import XCTest

/// FILMING for #313, removed before the PR is ready: plays the rise, the landing and a refusal in the boppin app built
/// to move (no Screens run), for the iOS Motion workflow to film, one video a test. While something moves the test
/// asks the app nothing and only sleeps. `mark` writes the moments worth a close look to the file `MARKS` names, as
/// seconds since 1970, which the workflow turns into times in the video.
final class MotionTests: XCTestCase {
    private static let environment = ProcessInfo.processInfo.environment
    private static let phase = environment["PHASE"] ?? ""

    override func setUpWithError() throws {
        try XCTSkipIf(Self.phase.isEmpty, "the iOS Motion workflow alone films these")
        continueAfterFailure = true
    }

    /// Not to watch: on a simulator just booted, the first launch's box took no focus.
    @MainActor func testAWarmUp() {
        scene { app in
            app.textFields["paste-box"].tap()
            pause(3)
        }
    }

    @MainActor func testPastedLinkLandsAfter2s() {
        scene { app in
            paste("bop/v1/bops/answers-after-2-s", into: app)
            mark("rise", for: 3)
            pause(1.4)
            mark("landing", for: 4)
            landed(app, after: 3)
            back(app)
        }
    }

    @MainActor func testPickedSuggestionLandsAfter2s() throws {
        try only("motion")
        scene { app in
            type("stand-in.test/paste/v1/suggestions/picked-after-2-s", into: app)
            pause(3)
            app.buttons.matching(NSPredicate(format: "label CONTAINS 'Rick Astley'")).firstMatch.tap()
            mark("pick-rise-and-landing", for: 9)
            landed(app, after: 4)
        }
    }

    @MainActor func testPastedLinkRefusedAfter2s() {
        scene { app in
            paste("paste/v1/bops/refused-after-2-s", into: app)
            mark("rise", for: 3)
            pause(1.4)
            mark("refusal", for: 3)
            pause(4)
        }
    }

    @MainActor func testPastedLinkRefusedAtOnce() throws {
        try only("motion")
        scene { app in
            paste("paste/v1/bops/not-a-source-music-app", into: app)
            mark("rise-and-refusal", for: 4)
            pause(4)
        }
    }

    @MainActor func testPastedLinkLandsAtOnce() throws {
        try only("motion")
        scene { app in
            paste("bop/v1/bops/new-song", into: app)
            mark("rise-and-landing", for: 6)
            landed(app, after: 4)
        }
    }

    private func only(_ phase: String) throws {
        try XCTSkipIf(Self.phase != phase, "filmed in the \(phase) phase alone")
    }

    @MainActor private func scene(_ play: @MainActor (XCUIApplication) -> Void) {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.textFields["paste-box"].waitForExistence(timeout: 60), "no Paste box")
        // The record slides in.
        pause(2)
        play(app)
        pause(1.5)
        app.terminate()
    }

    /// A link to the stand-in's `answer`, pasted from the edit menu: typed, it would arrive in pieces and bop the first
    /// piece, which names no answer.
    @MainActor private func paste(_ answer: String, into app: XCUIApplication) {
        let box = app.textFields["paste-box"]
        UIPasteboard.general.string = "https://stand-in.test/\(answer)"
        let pasteItem = app.menuItems["Paste"]
        for _ in 1...3 where !pasteItem.exists {
            box.tap()
            _ = pasteItem.waitForExistence(timeout: 5)
        }
        pasteItem.tap()
    }

    /// Words, for Suggestions.
    @MainActor private func type(_ text: String, into app: XCUIApplication) {
        let box = app.textFields["paste-box"]
        box.tap()
        // On a simulator just booted the first tap can leave the box without the keyboard.
        if !app.keyboards.firstMatch.waitForExistence(timeout: 5) { box.tap() }
        pause(1.2)
        box.typeText(text)
    }

    /// Asks for the Bop page only once the landing must be over.
    @MainActor private func landed(_ app: XCUIApplication, after seconds: TimeInterval) {
        pause(seconds)
        XCTAssertTrue(app.buttons["Copy link"].waitForExistence(timeout: 30), "no Bop page")
        pause(1.5)
    }

    @MainActor private func back(_ app: XCUIApplication) {
        app.navigationBars.buttons.firstMatch.tap()
        pause(2)
    }

    /// The `seconds` from about a second before now.
    private func mark(_ label: String, for seconds: Double) {
        guard let path = Self.environment["MARKS"] else { return }
        let line = "\(Date().timeIntervalSince1970 - 1) \(seconds) \(name.split(separator: " ").last?.dropLast() ?? "") \(label)\n"
        if let handle = FileHandle(forWritingAtPath: path) {
            handle.seekToEndOfFile()
            handle.write(Data(line.utf8))
            try? handle.close()
        } else {
            FileManager.default.createFile(atPath: path, contents: Data(line.utf8))
        }
    }

    private func pause(_ seconds: TimeInterval) {
        Thread.sleep(forTimeInterval: seconds)
    }
}
