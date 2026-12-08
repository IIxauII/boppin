import XCTest

/// PROTOTYPE for #235, never merged. Share boppin link both ways from Safari's share sheet, each several times:
/// in the share sheet's card ("Share boppin link (card)"), and through the boppin app ("Share boppin link
/// (app)"). The run's helper (`../tools/prototype-share-flows/helper.mjs`) records a clip per run and keeps the
/// times: this test's tap, and what the actions and the boppin app say of their own steps.
final class PrototypeShareFlows: XCTestCase {
    private enum Flow: String {
        case card, app

        var action: String { "Share boppin link (\(rawValue))" }
    }

    private struct Run {
        let name: String
        /// Whether the boppin app and its actions are ended first, so nothing of boppin is running at the tap.
        let cold: Bool
        /// How long both flows wait before asking for the bop, in milliseconds: boppin.de's answer, stood in for.
        let hold: Int
    }

    private let runs = [
        Run(name: "cold-1", cold: true, hold: 0),
        Run(name: "warm-1", cold: false, hold: 0),
        Run(name: "warm-2", cold: false, hold: 0),
        Run(name: "warm-3", cold: false, hold: 0),
        Run(name: "cold-2", cold: true, hold: 0),
        Run(name: "slow-cold", cold: true, hold: 1500),
        Run(name: "slow-warm", cold: false, hold: 1500),
    ]

    private let helper = "http://localhost:8788"

    override func setUpWithError() throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["PROTOTYPE"] == "YES", "the prototype's own workflow alone runs it")
        continueAfterFailure = true
    }

    @MainActor func test1InTheCard() async throws {
        try await share(.card)
    }

    @MainActor func test2ThroughTheBoppinApp() async throws {
        try await share(.app)
    }

    @MainActor private func share(_ flow: Flow) async throws {
        let standIn = try XCTUnwrap(ProcessInfo.processInfo.environment["STAND_IN"], "the workflow passes TEST_RUNNER_STAND_IN")
        let app = XCUIApplication()
        // Opened once, so the share sheet lists boppin's entries.
        app.launch()
        let safari = XCUIApplication.safari
        var first = true
        for run in runs {
            let name = "\(flow.rawValue)-\(run.name)"
            let page = try XCTUnwrap(URL(string: "\(standIn)/api/v1/music-apps\(run.hold > 0 ? "?hold=\(run.hold)" : "")"))
            await once(flow, run, named: name, page: page, first: first, app: app, safari: safari)
            first = false
        }
        await tell("record/stop")
        app.terminate()
        safari.terminate()
        XCUIDevice.shared.press(.home)
    }

    @MainActor private func once(_ flow: Flow, _ run: Run, named name: String, page: URL, first: Bool, app: XCUIApplication, safari: XCUIApplication) async {
        await tell("run?name=\(name)")
        let action = openSafarisShareSheet(on: page, in: safari, first: first, showing: flow.action)
        lookAt("\(name)-1-first-sheet")
        if first { keepTree(of: safari, as: "\(name)-first-sheet") }
        guard action.exists, action.isHittable else {
            XCTFail("\(flow.action) isn't in Safari's share sheet for \(name)")
            safari.terminate()
            return
        }

        if run.cold {
            await tell("kill")
            try? await Task.sleep(for: .seconds(1))
        }
        await tell("record/start?name=\(name)")
        try? await Task.sleep(for: .seconds(1.5))

        mark("tap-before")
        action.tap()
        mark("tap-after")

        // The card's Second share sheet is Safari's to show; the app flow's is the boppin app's own.
        let host = flow == .card ? safari : app
        let sheet = host.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'boppin.de'")).firstMatch
        var seen = sheet.waitForExistence(timeout: 15)
        if !seen, action.exists, action.isHittable {
            // A tap while the sheet still drew was lost on iOS 26: this run's time then counts from the second tap.
            mark("tap-again")
            action.tap()
            mark("tap-after")
        }
        seen = seen || sheet.waitForExistence(timeout: 30)
        mark(seen ? "sheet-seen" : "sheet-never-seen")
        XCTAssertTrue(seen, "no share sheet with the short link for \(name)")
        try? await Task.sleep(for: .seconds(2))
        lookAt("\(name)-2-second-sheet")
        if first { keepTree(of: host, as: "\(name)-second-sheet") }

        // Copy ends the sheet as sending would, and shows where the person is left.
        let copy = host.descendants(matching: .any).matching(NSPredicate(format: "label == 'Copy'")).firstMatch
        if copy.waitForExistence(timeout: 5) {
            copy.tap()
        } else {
            XCTFail("no Copy in the share sheet for \(name)")
        }
        _ = sheet.waitForNonExistence(timeout: 10)
        try? await Task.sleep(for: .seconds(2.5))
        lookAt("\(name)-3-after")
        await tell("record/stop")
    }

    /// Opens `page` in Safari and its share sheet, expands the sheet to its list of actions and scrolls to `title`.
    /// Gives the action back, waited for but not asserted.
    @MainActor private func openSafarisShareSheet(on page: URL, in safari: XCUIApplication, first: Bool, showing title: String) -> XCUIElement {
        if first {
            safari.launch()
        } else {
            safari.activate()
        }
        safari.open(page)
        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 30), "Safari didn't open the page")
        if first {
            _ = safari.cells["resumeBrowsingItemIdentifierContent"].waitForNonExistence(timeout: 20)
            for _ in 1...4 {
                let firstLaunch = [safari.buttons["Continue"], safari.buttons["Not Now"], safari.buttons["xmark.circle.fill"]]
                guard let button = firstLaunch.first(where: { $0.waitForExistence(timeout: 3) }) else { break }
                button.tap()
            }
        }

        let share = safari.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'share' OR identifier CONTAINS[c] 'share'")).firstMatch
        let more = safari.buttons["MoreMenuButton"]
        for _ in 1...2 where !share.waitForExistence(timeout: 10) && more.exists {
            more.tap()
        }
        XCTAssertTrue(share.waitForExistence(timeout: 10), "no Share in Safari")
        share.tap()

        let action = safari.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", title)).firstMatch
        // The half-height sheet shows three actions and View More; the rest are in the list behind it.
        let viewMore = safari.descendants(matching: .any).matching(NSPredicate(format: "label == 'View More'")).firstMatch
        if viewMore.waitForExistence(timeout: 15) {
            viewMore.tap()
        }
        // An action of a new app goes at the end of the list.
        for _ in 1...8 where !(action.waitForExistence(timeout: 2) && action.isHittable) {
            let from = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.8))
            let to = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3))
            from.press(forDuration: 0.05, thenDragTo: to)
        }
        return action
    }

    /// Tells the helper something and waits for its answer: a recording started, the boppin app ended.
    @MainActor private func tell(_ asked: String) async {
        guard let url = URL(string: "\(helper)/\(asked)") else { return }
        _ = try? await URLSession.shared.data(from: url)
    }

    /// Tells the helper when a step of this test happened, without waiting.
    @MainActor private func mark(_ step: String) {
        let at = String(format: "%.3f", Date().timeIntervalSince1970)
        guard let url = URL(string: "\(helper)/mark?step=\(step)&at=\(at)&pid=0") else { return }
        URLSession.shared.dataTask(with: url).resume()
    }

    @MainActor private func lookAt(_ screen: String) {
        keepScreen("prototype-\(screen)", in: "LOOKED_AT_DIR")
    }

    /// What XCTest sees of `app`, for finding an element the next run should tap.
    @MainActor private func keepTree(of app: XCUIApplication, as name: String) {
        guard let folder = ProcessInfo.processInfo.environment["LOOKED_AT_DIR"] else { return }
        try? app.debugDescription.write(toFile: "\(folder)/prototype-\(name).txt", atomically: true, encoding: .utf8)
    }
}
