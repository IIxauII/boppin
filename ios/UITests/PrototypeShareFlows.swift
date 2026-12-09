import XCTest

/// PROTOTYPE for #254, never merged. Open in boppin from Safari's share sheet, several ways: showing nothing,
/// showing a card on the way, and with an open call that fails. The run's helper
/// (`../tools/prototype-share-flows/helper.mjs`) records a clip per run and keeps the times: this test's tap, and
/// what the action and the boppin app say of their own steps.
final class PrototypeShareFlows: XCTestCase {
    private struct Run {
        let name: String
        /// What the page's address asks of the action: `way=nothing`, `way=card` (a card on the way) or `way=late`
        /// (a card only once the open call failed); `open=nowhere` for an address no app takes, so the open call
        /// fails; `end=atonce` to end right after the call, without waiting for its answer. Way C, where the card
        /// makes the bop first: `way=bopwhole` hands the boppin app the whole bop, `way=boplink` its share ID to
        /// read again. `hold=<milliseconds>` waits that long before the bop is asked for, wherever that is.
        let asks: String
        /// Whether the boppin app and its actions are ended first, so nothing of boppin is running at the tap.
        var cold = false

        var fails: Bool { asks.contains("open=nowhere") }
    }

    private let opens = [
        Run(name: "warm-up", asks: "way=nothing"),
        Run(name: "nothing-cold", asks: "way=nothing", cold: true),
        Run(name: "nothing-warm-1", asks: "way=nothing"),
        Run(name: "nothing-warm-2", asks: "way=nothing"),
        Run(name: "atonce-warm-1", asks: "way=nothing&end=atonce"),
        Run(name: "atonce-warm-2", asks: "way=nothing&end=atonce"),
        Run(name: "card-warm-1", asks: "way=card"),
        Run(name: "card-warm-2", asks: "way=card"),
        Run(name: "card-cold", asks: "way=card", cold: true),
    ]

    private let failures = [
        Run(name: "warm-up-2", asks: "way=nothing"),
        Run(name: "nothing-fails", asks: "way=nothing&open=nowhere"),
        Run(name: "late-fails-1", asks: "way=late&open=nowhere"),
        Run(name: "late-fails-2", asks: "way=late&open=nowhere"),
        Run(name: "late-fails-cold", asks: "way=late&open=nowhere", cold: true),
        Run(name: "card-fails", asks: "way=card&open=nowhere"),
    ]

    /// A against C's two forms. Runner speed differs between runs, and within one: the ways take turns.
    private let ways = [(name: "a", asks: "way=nothing"), (name: "cw", asks: "way=bopwhole"), (name: "cl", asks: "way=boplink")]

    /// Warm runs, each round starting with another way, so none always follows the same one.
    private func warm(rounds: ClosedRange<Int>) -> [Run] {
        var runs = [Run(name: "warm-up-\(rounds.lowerBound)", asks: "way=nothing")]
        for round in rounds {
            for turn in 0..<ways.count {
                let way = ways[(turn + round - 1) % ways.count]
                runs.append(Run(name: "\(way.name)-warm-\(round)", asks: way.asks))
            }
        }
        return runs
    }

    /// A slow answer, to see where the wait is spent, and a cold start of each.
    private var heldAndCold: [Run] {
        var runs = [Run(name: "warm-up-held", asks: "way=nothing")]
        for way in ways {
            runs.append(Run(name: "\(way.name)-held", asks: "\(way.asks)&hold=3000"))
        }
        for way in ways {
            runs.append(Run(name: "\(way.name)-cold", asks: way.asks, cold: true))
        }
        return runs
    }

    private let title = "Share boppin link (app)"
    private let helper = "http://localhost:8788"

    override func setUpWithError() throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["PROTOTYPE"] == "YES", "the prototype's own workflow alone runs it")
        continueAfterFailure = true
    }

    @MainActor func test1Warm() async throws {
        try await go(through: warm(rounds: 1...3))
    }

    @MainActor func test2Warm() async throws {
        try await go(through: warm(rounds: 4...6))
    }

    @MainActor func test3HeldAndCold() async throws {
        try await go(through: heldAndCold)
    }

    /// The earlier runs of this ticket, A against B and the failed open: run again only when asked for.
    @MainActor func test4Earlier() async throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["EARLIER"] == "YES", "measured in run 48397443030")
        try await go(through: opens)
        try await go(through: failures)
    }

    @MainActor private func go(through runs: [Run]) async throws {
        let standIn = try XCTUnwrap(ProcessInfo.processInfo.environment["STAND_IN"], "the workflow passes TEST_RUNNER_STAND_IN")
        let app = XCUIApplication()
        // Opened once, so the share sheet lists boppin's entries.
        app.launch()
        let safari = XCUIApplication.safari
        var first = true
        for run in runs {
            let page = try XCTUnwrap(URL(string: "\(standIn)/api/v1/music-apps?\(run.asks)"))
            await once(run, page: page, first: first, app: app, safari: safari)
            first = false
        }
        await tell("record/stop")
        app.terminate()
        safari.terminate()
        XCUIDevice.shared.press(.home)
    }

    @MainActor private func once(_ run: Run, page: URL, first: Bool, app: XCUIApplication, safari: XCUIApplication) async {
        let name = run.name
        await tell("run?name=\(name)")
        let action = openSafarisShareSheet(on: page, in: safari, first: first, showing: title)
        lookAt("\(name)-1-first-sheet")
        guard action.exists, action.isHittable else {
            XCTFail("\(title) isn't in Safari's share sheet for \(name)")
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

        if run.fails {
            await afterAFailedOpen(run, safari: safari)
            return
        }
        let song = app.staticTexts["Never Gonna Give You Up"]
        let seen = song.waitForExistence(timeout: 60)
        mark(seen ? "bop-page-seen" : "bop-page-never-seen")
        XCTAssertTrue(seen, "no Bop page for \(name)")
        try? await Task.sleep(for: .seconds(2))
        lookAt("\(name)-2-bop-page")
        await tell("record/stop")
        // Back at the Paste box, so the next run's Bop page is its own.
        if seen { app.navigationBars.buttons.element(boundBy: 0).tap() }
        try? await Task.sleep(for: .seconds(1))
        // What the music app is left showing, if it still runs.
        mark("safari-state-\(safari.state.rawValue)")
        guard safari.state != .notRunning else {
            mark("safari-not-running")
            return
        }
        safari.activate()
        _ = safari.wait(for: .runningForeground, timeout: 15)
        try? await Task.sleep(for: .seconds(2))
        lookAt("\(name)-3-back-in-safari")
    }

    @MainActor private func afterAFailedOpen(_ run: Run, safari: XCUIApplication) async {
        let name = run.name
        let tryAgain = safari.buttons["card-try-again"]
        if run.asks.contains("way=nothing") {
            try? await Task.sleep(for: .seconds(5))
            lookAt("\(name)-2-after")
            XCTAssertFalse(tryAgain.exists, "a card where nothing was to show")
        } else {
            let seen = tryAgain.waitForExistence(timeout: 30)
            mark(seen ? "refusal-seen" : "refusal-never-seen")
            XCTAssertTrue(seen, "no card saying boppin didn't open for \(name)")
            try? await Task.sleep(for: .seconds(2))
            lookAt("\(name)-2-could-not-open")
            if seen {
                tryAgain.tap()
                try? await Task.sleep(for: .seconds(3))
                lookAt("\(name)-3-tried-again")
                let close = safari.buttons["card-close"]
                if close.exists { close.tap() }
                try? await Task.sleep(for: .seconds(2.5))
                lookAt("\(name)-4-closed")
            }
        }
        await tell("record/stop")
    }

    /// Opens `page` in Safari and its share sheet, expands the sheet to its list of actions and scrolls to `title`.
    /// Gives the action back, waited for but not asserted.
    @MainActor private func openSafarisShareSheet(on page: URL, in safari: XCUIApplication, first: Bool, showing title: String) -> XCUIElement {
        let share = safari.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'share' OR identifier CONTAINS[c] 'share'")).firstMatch
        let more = safari.buttons["MoreMenuButton"]
        // Safari now and then came up without its Share, or with the last run's sheet still over it: then once more, from a fresh Safari.
        for attempt in 1...3 {
            let fresh = first || attempt > 1 || safari.state == .notRunning
            if attempt > 1 { safari.terminate() }
            if fresh {
                safari.launch()
            } else {
                safari.activate()
            }
            safari.open(page)
            _ = safari.wait(for: .runningForeground, timeout: 30)
            if fresh {
                _ = safari.cells["resumeBrowsingItemIdentifierContent"].waitForNonExistence(timeout: 20)
                for _ in 1...4 {
                    let firstLaunch = [safari.buttons["Continue"], safari.buttons["Not Now"], safari.buttons["xmark.circle.fill"]]
                    guard let button = firstLaunch.first(where: { $0.waitForExistence(timeout: 3) }) else { break }
                    button.tap()
                }
            }
            for _ in 1...2 where !share.waitForExistence(timeout: 10) && more.exists {
                more.tap()
            }
            if share.waitForExistence(timeout: 10), share.isHittable { break }
            mark("no-share-in-safari-\(attempt)")
        }

        let action = safari.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", title)).firstMatch
        guard share.exists, share.isHittable else { return action }
        share.tap()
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
