import UIKit
import XCTest

/// PROTOTYPE for #262, "Does the picked motion hold up in the iOS boppin app?". Throwaway: never merged.
///
/// Plays each scene of the picked motion in the boppin app built to move (no Screens run), for the iOS Motion
/// workflow to film: one video a scene, started and stopped through the stand-in's `GET /prototype?…`, which also
/// sets how long the stand-in holds a bop's answer and which answer a paste gets. The workflow runs the class three
/// times: `motion`, then `reduce-motion` with the simulator's Reduce Motion on, then `reduce-motion-cross-fade` with
/// Prefer Cross-Fade Transitions on as well; the later two film four scenes each.
final class MotionTests: XCTestCase {
    private static let environment = ProcessInfo.processInfo.environment
    private static let phase = environment["PHASE"] ?? ""
    private static let standInAddress = environment["STAND_IN"] ?? "http://localhost:8787"

    private let link = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
    private let shortLink = "https://boppin.de/s/Ab3dE9xZ"
    private let slow = ["PROTOTYPE_SLOW": "4"]
    private let crossFadePush = ["PROTOTYPE_PUSH": "crossFade"]

    override func setUpWithError() throws {
        try XCTSkipIf(Self.phase.isEmpty, "the iOS Motion workflow alone films these")
        continueAfterFailure = true
    }

    // MARK: A paste

    @MainActor func test01PickedSuggestionAnsweredAfter2s() {
        scene("01-picked-suggestion-2s", hold: 2, answer: "bop/v1/bops/store-listing-song") { app in
            pick(in: app)
            landed(app, stays: 3)
            back(app)
        }
    }

    @MainActor func test02PastedLinkAnsweredAtOnce() throws {
        try motionOnly()
        scene("02-pasted-link-300ms", hold: 0.3) { app in
            paste(into: app)
            landed(app, stays: 3)
            back(app)
        }
    }

    @MainActor func test03PastedLinkAnsweredAfter2s() {
        scene("03-pasted-link-2s", hold: 2) { app in
            paste(into: app)
            landed(app, stays: 3)
            back(app)
        }
    }

    @MainActor func test04BackSwipeDuringTheLanding() throws {
        try motionOnly()
        scene("04-back-swipe-during-landing", hold: 2) { app in
            paste(into: app)
            XCTAssertTrue(app.buttons["Copy link"].waitForExistence(timeout: 30), "no Bop page")
            swipeBack(in: app, holding: 0.4)
            pause(3)
        }
    }

    @MainActor func test05LandingAtAQuarterSpeed() throws {
        try motionOnly()
        scene("05-landing-quarter-speed", hold: 2, environment: slow) { app in
            paste(into: app)
            landed(app, stays: 7)
        }
    }

    @MainActor func test06BackSwipeDuringTheLandingAtAQuarterSpeed() throws {
        try motionOnly()
        scene("06-back-swipe-quarter-speed", hold: 2, environment: slow) { app in
            paste(into: app)
            XCTAssertTrue(app.buttons["Copy link"].waitForExistence(timeout: 30), "no Bop page")
            pause(0.4)
            swipeBack(in: app, holding: 1)
            pause(6)
        }
    }

    // MARK: A refusal

    @MainActor func test07RefusalAfter2sThenTryAgain() {
        scene("07-refusal-2s-try-again", hold: 2, answer: "paste/v1/bops/music-app-not-answering") { app in
            paste(into: app)
            let reason = app.staticTexts["refusal"]
            XCTAssertTrue(reason.waitForExistence(timeout: 30), "no refusal")
            pause(2.5)
            app.buttons["Try again"].tap()
            pause(1)
            XCTAssertTrue(reason.waitForExistence(timeout: 30), "no refusal after Try again")
            pause(2)
            // A tap on the box: the keyboard comes and the note rides up with the box; a change takes the note away.
            let box = app.textFields["paste-box"]
            box.tap()
            pause(2)
            box.typeText("x")
            pause(2)
        }
    }

    @MainActor func test08RefusalAtOnce() throws {
        try motionOnly()
        scene("08-refusal-300ms", hold: 0.3, answer: "paste/v1/bops/music-app-not-answering") { app in
            paste(into: app)
            XCTAssertTrue(app.staticTexts["refusal"].waitForExistence(timeout: 30), "no refusal")
            pause(3)
        }
    }

    // MARK: A Claimed link

    @MainActor func test09ClaimedLinkReadAfter2s() {
        claimedLinkScene("09-claimed-link-2s", hold: 2)
    }

    @MainActor func test10ClaimedLinkWithASavedMusicApp() throws {
        try motionOnly()
        // Tidal's link on the stand-in's bop is a Search link, so nothing Auto-opens and leaves the boppin app.
        claimedLinkScene("10-claimed-link-saved-music-app", hold: 2, environment: ["PROTOTYPE_SAVED_MUSIC_APP": "tidal:Tidal"])
    }

    @MainActor func test11ClaimedLinkReadAtOnce() throws {
        try motionOnly()
        claimedLinkScene("11-claimed-link-300ms", hold: 0.3)
    }

    /// The boppin app not running: there is no Paste screen's record at rest to rise from.
    @MainActor func test12ClaimedLinkOnAColdStart() throws {
        try motionOnly()
        standIn("hold=2&answer=")
        let app = configured([:])
        standIn("record=\(Self.phase)-12-claimed-link-cold-start")
        pause(0.7)
        app.open(try XCTUnwrap(URL(string: shortLink)))
        landed(app, stays: 3)
        standIn("stop=1")
        app.terminate()
    }

    // MARK: iOS 27's cross-fade in place of the push's slide

    @MainActor func test13CrossFadePush() throws {
        try motionOnly()
        scene("13-cross-fade-push", hold: 2, answer: "bop/v1/bops/store-listing-song", environment: crossFadePush) { app in
            pick(in: app)
            landed(app, stays: 3)
            back(app)
        }
    }

    @MainActor func test14CrossFadePushAtAQuarterSpeed() throws {
        try motionOnly()
        scene("14-cross-fade-push-quarter-speed", hold: 2, environment: slow.merging(crossFadePush) { _, new in new }) { app in
            paste(into: app)
            landed(app, stays: 7)
        }
    }

    // MARK: What the scenes share

    private func motionOnly() throws {
        try XCTSkipIf(Self.phase != "motion", "filmed in the first phase alone")
    }

    /// Launches the boppin app, films `play` as `<phase>-<name>.mp4`, and ends the app.
    @MainActor private func scene(
        _ name: String,
        hold: Double,
        answer: String = "",
        environment: [String: String] = [:],
        _ play: @MainActor (XCUIApplication) -> Void
    ) {
        standIn("hold=\(hold)&answer=\(answer)")
        let app = configured(environment)
        app.launch()
        XCTAssertTrue(app.textFields["paste-box"].waitForExistence(timeout: 60), "no Paste box")
        // The record slides in.
        pause(2)
        standIn("record=\(Self.phase)-\(name)")
        pause(0.7)
        play(app)
        pause(1.5)
        standIn("stop=1")
        app.terminate()
    }

    /// The running boppin app opens the link by itself 9 s after launch (`Prototype.claims`), by when the video runs:
    /// handing it over from here would relaunch the app.
    @MainActor private func claimedLinkScene(_ name: String, hold: Double, environment: [String: String] = [:]) {
        let claims = ["PROTOTYPE_CLAIM": shortLink, "PROTOTYPE_CLAIM_AFTER": "9"]
        scene(name, hold: hold, environment: claims.merging(environment) { _, new in new }) { app in
            landed(app, stays: 3)
            back(app)
        }
    }

    /// The boppin app, not launched yet. Where the simulator's own Reduce Motion didn't switch on, the app is told to
    /// act as if it had: the system's push then still slides.
    @MainActor private func configured(_ environment: [String: String]) -> XCUIApplication {
        let app = XCUIApplication()
        app.terminate()
        var all = ["PROTOTYPE": "YES"].merging(environment) { _, new in new }
        let reduced = UIAccessibility.isReduceMotionEnabled
        print("MOTION \(Self.phase): Reduce Motion \(reduced), Prefer Cross-Fade Transitions \(UIAccessibility.prefersCrossFadeTransitions)")
        if Self.phase != "motion", !reduced {
            all["PROTOTYPE_REDUCE_MOTION"] = "YES"
            print("MOTION \(Self.phase): the simulator's Reduce Motion is off, so the app is told by PROTOTYPE_REDUCE_MOTION")
        }
        app.launchEnvironment = all
        return app
    }

    /// Sets what the stand-in holds, answers and films.
    private func standIn(_ query: String) {
        guard let url = URL(string: "\(Self.standInAddress)/prototype?\(query)") else {
            XCTFail("no address for \(query)")
            return
        }
        let said = (try? String(contentsOf: url, encoding: .utf8)) ?? "no answer"
        print("MOTION stand-in \(query): \(said)")
    }

    @MainActor private func typeIn(_ text: String, into app: XCUIApplication) {
        let box = app.textFields["paste-box"]
        box.tap()
        pause(1.2)
        box.typeText(text)
    }

    /// Types words and picks the best match, the row next to the box.
    @MainActor private func pick(in app: XCUIApplication) {
        typeIn("vangelis blade", into: app)
        let best = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Blade Runner Blues'")).firstMatch
        XCTAssertTrue(best.waitForExistence(timeout: 20), "no Suggestions above the Paste box")
        pause(1.2)
        best.tap()
    }

    /// Types a link and Return, which bops it as a paste does.
    @MainActor private func paste(into app: XCUIApplication) {
        typeIn(link + "\n", into: app)
    }

    @MainActor private func landed(_ app: XCUIApplication, stays: TimeInterval) {
        XCTAssertTrue(app.buttons["Copy link"].waitForExistence(timeout: 30), "no Bop page")
        pause(stays)
    }

    @MainActor private func back(_ app: XCUIApplication) {
        app.navigationBars.buttons.firstMatch.tap()
        pause(2)
    }

    @MainActor private func swipeBack(in app: XCUIApplication, holding: TimeInterval) {
        let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.03, dy: 0.6))
        let to = app.coordinate(withNormalizedOffset: CGVector(dx: 0.85, dy: 0.6))
        from.press(forDuration: 0.05, thenDragTo: to, withVelocity: .slow, thenHoldForDuration: holding)
    }

    private func pause(_ seconds: TimeInterval) {
        Thread.sleep(forTimeInterval: seconds)
    }
}
