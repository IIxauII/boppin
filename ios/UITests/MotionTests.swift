import UIKit
import XCTest

/// PROTOTYPE for #262, "Does the picked motion hold up in the iOS boppin app?". Throwaway: never merged.
///
/// Plays each scene of the picked motion in the boppin app built to move (no Screens run), for the iOS Motion
/// workflow to film: one video a scene, started and stopped through the stand-in's `GET /prototype?…`, which also
/// sets how long the stand-in holds a bop's answer and which answer a paste gets. The workflow runs the class three
/// times: `motion`, then `reduce-motion` with the simulator's Reduce Motion on, then `reduce-motion-cross-fade` with
/// Prefer Cross-Fade Transitions on as well; the later two film a few scenes each.
///
/// While something moves the test asks the app nothing and only waits: a question about the screen holds the app's
/// main thread, for up to 18 s on a runner, and the first run's videos showed the record standing still over the
/// sleeve because of it. `mark` tells the stand-in where in the video the frames worth a closer look are.
final class MotionTests: XCTestCase {
    private static let environment = ProcessInfo.processInfo.environment
    private static let phase = environment["PHASE"] ?? ""
    private static let standInAddress = environment["STAND_IN"] ?? "http://localhost:8787"

    private let link = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
    private let shortLink = "https://boppin.de/s/Ab3dE9xZ"
    private let slow = ["PROTOTYPE_SLOW": "4"]
    private let movesAnyway = ["PROTOTYPE_IGNORE_REDUCE_MOTION": "YES"]

    /// `SCENES=09-12`: the workflow films a few scenes a step, and saves what it has after each.
    private static let scenes: ClosedRange<Int> = {
        let ends = (environment["SCENES"] ?? "").split(separator: "-").compactMap { Int($0) }
        return ends.count == 2 && ends[0] <= ends[1] ? ends[0]...ends[1] : 0...99
    }()

    override func setUpWithError() throws {
        try XCTSkipIf(Self.phase.isEmpty, "the iOS Motion workflow alone films these")
        let number = Int(name.drop(while: { !$0.isNumber }).prefix(2)) ?? 0
        try XCTSkipIf(!Self.scenes.contains(number), "scene \(number) is not among \(Self.scenes), which this step films")
        continueAfterFailure = true
    }

    // MARK: A paste

    @MainActor func test01PickedSuggestionAnsweredAfter2s() {
        scene("01-picked-suggestion-2s", hold: 2, answer: "bop/v1/bops/store-listing-song") { app in
            pickedAndLanded(app, hold: 2)
            back(app)
        }
    }

    @MainActor func test02PastedLinkAnsweredAtOnce() throws {
        try only("motion")
        scene("02-pasted-link-300ms", hold: 0.3) { app in
            paste(into: app)
            mark("rise-and-landing", in: -1.2, for: 4.5)
            landed(app, after: 3.5)
            back(app)
        }
    }

    @MainActor func test03PastedLinkAnsweredAfter2s() {
        scene("03-pasted-link-2s", hold: 2) { app in
            pastedAndLanded(app, hold: 2)
            back(app)
        }
    }

    @MainActor func test04BackSwipeDuringTheLanding() throws {
        try only("motion")
        scene("04-back-swipe-during-landing", hold: 2) { app in
            paste(into: app)
            mark("landing-and-back-swipe", in: 2 - 1.3, for: 6)
            // The bop lands about 1.45 s from here and the push takes half a second: the swipe starts in the dip.
            pause(2)
            swipeBack(in: app, holding: 0.4)
            pause(3)
        }
    }

    @MainActor func test05LandingAtAQuarterSpeed() throws {
        try only("motion")
        scene("05-landing-quarter-speed", hold: 4, environment: slow) { app in
            pastedAndLanded(app, hold: 4, slowed: true)
        }
    }

    @MainActor func test06BackSwipeDuringTheLandingAtAQuarterSpeed() throws {
        try only("motion")
        scene("06-back-swipe-quarter-speed", hold: 4, environment: slow) { app in
            paste(into: app)
            mark("landing-and-back-swipe", in: 4 - 1.3, for: 12, fps: 6)
            // The bop lands about 3.45 s from here, the push takes 2 s at this speed and the landing 4.1 s.
            pause(4 + 1.85)
            swipeBack(in: app, holding: 1)
            pause(6)
        }
    }

    // MARK: A refusal

    @MainActor func test07RefusalAfter2sThenTryAgain() {
        scene("07-refusal-2s-try-again", hold: 2, answer: "paste/v1/bops/music-app-not-answering") { app in
            paste(into: app)
            mark("rise", in: -1.2, for: 3)
            mark("refusal", in: 2 - 1.3, for: 3)
            pause(2 + 2.5)
            let reason = app.staticTexts["refusal"]
            XCTAssertTrue(reason.waitForExistence(timeout: 30), "no refusal")
            pause(1)
            app.buttons["Try again"].tap()
            mark("try-again", in: -2.5, for: 9, fps: 8)
            pause(2 + 3.5)
            XCTAssertTrue(reason.waitForExistence(timeout: 30), "no refusal after Try again")
            pause(1)
            // A tap on the box: the keyboard comes and the note rides up with the box; a change takes the note away.
            let box = app.textFields["paste-box"]
            box.tap()
            pause(2)
            box.typeText("x")
            pause(2)
        }
    }

    @MainActor func test08RefusalAtOnce() throws {
        try only("motion")
        scene("08-refusal-300ms", hold: 0.3, answer: "paste/v1/bops/music-app-not-answering") { app in
            paste(into: app)
            mark("rise-and-refusal", in: -1.2, for: 4.5)
            pause(3.5)
            XCTAssertTrue(app.staticTexts["refusal"].waitForExistence(timeout: 30), "no refusal")
            pause(1)
        }
    }

    // MARK: A Claimed link

    @MainActor func test09ClaimedLinkReadAfter2s() {
        claimedLinkScene("09-claimed-link-2s", hold: 2)
    }

    @MainActor func test10ClaimedLinkWithASavedMusicApp() throws {
        try only("motion")
        // Tidal's link on the stand-in's bop is a Search link, so nothing Auto-opens and leaves the boppin app.
        claimedLinkScene("10-claimed-link-saved-music-app", hold: 2, environment: ["PROTOTYPE_SAVED_MUSIC_APP": "tidal:Tidal"])
    }

    @MainActor func test11ClaimedLinkReadAtOnce() throws {
        try only("motion")
        claimedLinkScene("11-claimed-link-300ms", hold: 0.3)
    }

    @MainActor func test12ClaimedLinkAtAQuarterSpeed() throws {
        try only("motion")
        claimedLinkScene("12-claimed-link-quarter-speed", hold: 4, environment: slow)
    }

    /// The boppin app not running. The stand-in launches it on the simulator with the link to open at once: the
    /// test's own launch holds the app for seconds before its first frame, and the Paste screen's record is then in
    /// sight to rise from, as it never is on a real cold start.
    /// The Paste screen shows for an instant, and its record rises from wherever its slide in has it.
    @MainActor func test13ClaimedLinkOnAColdStart() throws {
        try only("motion")
        coldStart("13-claimed-link-cold-start", "cold=\(shortLink)")
    }

    /// The link's screen is there with no push, its record in place.
    @MainActor func test18ClaimedLinkOnAColdStartWithNoPush() throws {
        try only("motion")
        coldStart("18-claimed-link-cold-start-no-push", "cold=\(shortLink)&plain=1")
    }

    @MainActor private func coldStart(_ name: String, _ launch: String) {
        standIn("hold=2&answer=")
        let app = XCUIApplication()
        app.terminate()
        standIn("record=\(Self.phase)-\(name)")
        pause(1)
        standIn(launch)
        // On a runner the app's first frame comes up to 6 s after its launch.
        mark("cold-start", in: 0, for: 14, fps: 6)
        pause(16)
        standIn("stop=1")
        app.terminate()
    }

    // iOS 27's `.navigationTransition(.crossFade)` on the pushed screen was filmed twice, inside an `if` and on a
    // destination of its own (run 48433044442, scenes 14 and 15): the push slid both times, so no scene films it.

    // MARK: The record flying over the push the system dissolves for Prefer Cross-Fade Transitions

    @MainActor func test16FlightOverTheSystemsDissolve() throws {
        try only("reduce-motion-cross-fade")
        scene("16-flight-over-the-systems-dissolve", hold: 2, environment: movesAnyway) { app in
            pastedAndLanded(app, hold: 2)
            back(app)
        }
    }

    @MainActor func test17FlightOverTheSystemsDissolveAtAQuarterSpeed() throws {
        try only("reduce-motion-cross-fade")
        scene("17-flight-over-the-systems-dissolve-quarter-speed", hold: 4, environment: slow.merging(movesAnyway) { _, new in new }) { app in
            pastedAndLanded(app, hold: 4, slowed: true)
        }
    }

    // MARK: What the scenes share

    private func only(_ phase: String) throws {
        try XCTSkipIf(Self.phase != phase, "filmed in the \(phase) phase alone")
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

    /// The running boppin app opens the link when the stand-in lets it (`Prototype.claimsOnGo`): handing it over
    /// from here would relaunch the app.
    @MainActor private func claimedLinkScene(_ name: String, hold: Double, environment: [String: String] = [:]) {
        let claims = ["PROTOTYPE_CLAIM": shortLink, "PROTOTYPE_CLAIM_AFTER": "go"]
        let slowed = environment["PROTOTYPE_SLOW"] != nil
        scene(name, hold: hold, environment: claims.merging(environment) { _, new in new }) { app in
            standIn("go=1")
            if slowed {
                mark("rise-and-grows", in: -0.5, for: 12, fps: 6)
            } else {
                mark("rise", in: -0.5, for: 3)
                if hold > 1 { mark("grows", in: hold - 1, for: 3) }
            }
            landed(app, after: hold + (slowed ? 8 : 3))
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

    /// Frames worth a closer look: from `start` seconds from now, for `seconds`.
    private func mark(_ label: String, in start: Double, for seconds: Double, fps: Int = 12) {
        standIn("mark=\(label)&in=\(start)&for=\(seconds)&fps=\(fps)")
    }

    @MainActor private func typeIn(_ text: String, into app: XCUIApplication) {
        let box = app.textFields["paste-box"]
        box.tap()
        pause(1.2)
        box.typeText(text)
    }

    /// Types words, picks the best match, the row next to the box, and waits out the answer and the landing.
    @MainActor private func pickedAndLanded(_ app: XCUIApplication, hold: Double) {
        typeIn("vangelis blade", into: app)
        pause(3)
        app.buttons.matching(NSPredicate(format: "label CONTAINS 'Blade Runner Blues'")).firstMatch.tap()
        // A tap comes back up to 2.5 s after it: the bop may land at once or `hold` from here.
        mark("wait-and-landing", in: -3, for: hold + 4)
        landed(app, after: hold + 2)
    }

    /// Types a link and Return, which bops it as a paste does.
    @MainActor private func paste(into app: XCUIApplication) {
        typeIn(link + "\n", into: app)
    }

    /// The typing comes back about half a second after its Return, so the bop lands `hold` − 0.55 s from then.
    @MainActor private func pastedAndLanded(_ app: XCUIApplication, hold: Double, slowed: Bool = false) {
        paste(into: app)
        mark("rise", in: -1.2, for: slowed ? 6 : 3, fps: slowed ? 6 : 12)
        mark("landing", in: hold - 1.3, for: slowed ? 9 : 3, fps: slowed ? 8 : 12)
        landed(app, after: hold + (slowed ? 8 : 2.5))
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

    @MainActor private func swipeBack(in app: XCUIApplication, holding: TimeInterval) {
        let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.03, dy: 0.6))
        let to = app.coordinate(withNormalizedOffset: CGVector(dx: 0.85, dy: 0.6))
        from.press(forDuration: 0.05, thenDragTo: to, withVelocity: .slow, thenHoldForDuration: holding)
    }

    private func pause(_ seconds: TimeInterval) {
        Thread.sleep(forTimeInterval: seconds)
    }
}
