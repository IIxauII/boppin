import XCTest

/// PROTOTYPE for #242, never merged: does a see-through, full-screen share entry hold on iOS 26 and 27?
/// Shares the helper's page from Safari to each throwaway extension (`PrototypeTop/` and its siblings), which draw
/// the small card over a clear view, and takes what a person would see: the card over the page, the Second share
/// sheet over it, and the page after the card left. The run's helper
/// (`../tools/prototype-see-through/helper.mjs`) serves the page, records a clip per run and keeps what the
/// extensions say of how iOS presented them.
final class PrototypeSeeThrough: XCTestCase {
    private enum Variant: String, CaseIterable {
        case top, attr, ffx, none, action

        /// The entry's name in Safari's share sheet.
        var entry: String {
            self == .action ? "Bop action" : "bop \(rawValue)"
        }

        var isAction: Bool { self == .action }
    }

    private enum Does {
        /// Waits for the Second share sheet and ends it with Copy.
        case share
        /// Leaves the card while it still says bopping.
        case leave(by: String)
        case refused(triesAgain: Bool)
    }

    private struct Run {
        let name: String
        let variant: Variant
        /// What the shared address asks of the extension, as `SeeThrough.Asks` reads it.
        let asks: String
        let does: Does
        var dark = false
    }

    private let helper = "http://localhost:8788"
    @MainActor private static var needsLaunch = true

    override func setUpWithError() throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["PROTOTYPE"] == "YES", "the prototype's own workflow alone runs it")
        continueAfterFailure = true
    }

    /// Each variant as it comes, and once more with every superview made clear.
    @MainActor func test1HowEachIsPresented() async {
        await go(Variant.allCases.flatMap { variant in
            [
                Run(name: "\(variant.rawValue)-plain", variant: variant, asks: "hold=3500", does: .share),
                Run(name: "\(variant.rawValue)-clear", variant: variant, asks: "hold=1200&clear=1", does: .share),
            ]
        })
    }

    @MainActor func test2HowTheCardLeaves() async {
        await go([Variant.top, .action].flatMap { variant in
            ["close", "tap-beside", "drag-down"].map { how in
                Run(name: "\(variant.rawValue)-leave-by-\(how)", variant: variant, asks: "hold=9000", does: .leave(by: how))
            }
        })
    }

    @MainActor func test3Refused() async {
        await go([Variant.top, .action].flatMap { variant in
            [
                Run(name: "\(variant.rawValue)-refused", variant: variant, asks: "named=paste/v1/bops/not-a-song", does: .refused(triesAgain: false)),
                Run(name: "\(variant.rawValue)-refused-try-again", variant: variant, asks: "named=paste/v1/bops/music-app-not-answering", does: .refused(triesAgain: true)),
            ]
        })
    }

    /// The Second share sheet's header and what is under it.
    @MainActor func test4TheSecondShareSheet() async {
        await go([
            Run(name: "action-header-none", variant: .action, asks: "hold=600&header=none", does: .share),
            Run(name: "action-header-title", variant: .action, asks: "hold=600&header=title", does: .share),
            Run(name: "action-dim-kept", variant: .action, asks: "hold=600&dim=keep", does: .share),
            Run(name: "top-dim-kept", variant: .top, asks: "hold=600&dim=keep", does: .share),
        ])
    }

    @MainActor func test5Dark() async {
        await go([
            Run(name: "top-dark", variant: .top, asks: "hold=3500", does: .share, dark: true),
            Run(name: "action-dark", variant: .action, asks: "hold=3500", does: .share, dark: true),
            Run(name: "action-dark-refused", variant: .action, asks: "named=paste/v1/bops/music-app-not-answering", does: .refused(triesAgain: false), dark: true),
        ])
    }

    @MainActor private func go(_ runs: [Run]) async {
        let app = XCUIApplication()
        // Opened once, so the share sheet lists boppin's entries.
        app.launch()
        let safari = XCUIApplication.safari
        Self.needsLaunch = true
        for run in runs {
            if run.dark { await tell("appearance?to=dark") }
            await once(run, safari: safari)
            if run.dark { await tell("appearance?to=light") }
        }
        await tell("record/stop")
        app.terminate()
        safari.terminate()
        XCUIDevice.shared.press(.home)
    }

    @MainActor private func once(_ run: Run, safari: XCUIApplication) async {
        await tell("run?name=\(run.name)")
        guard let page = URL(string: "\(helper)/song?run=\(run.name)&\(run.asks)") else { return }
        let entry = openSafarisShareSheet(on: page, in: safari, showing: run.variant)
        if run.name.hasSuffix("-plain") { keepTree(of: safari, as: "\(run.name)-first-sheet") }
        guard entry.exists, entry.isHittable else {
            snap(run, "0-no-entry")
            XCTFail("\(run.variant.entry) isn't in Safari's share sheet for \(run.name)")
            Self.needsLaunch = true
            safari.terminate()
            return
        }

        await tell("record/start?name=\(run.name)")
        try? await Task.sleep(for: .seconds(1))
        mark("tap")
        entry.tap()

        let any = safari.descendants(matching: .any)
        let bopping = any.matching(NSPredicate(format: "label == 'bopping'")).firstMatch
        let copy = any.matching(NSPredicate(format: "label == 'Copy'")).firstMatch
        // The card's own ✕ and Close: Safari's share sheet has a Close of its own.
        let close = any.matching(NSPredicate(format: "identifier == 'prototype-close'")).firstMatch
        // The Second share sheet names the short link's host or the song; the first names the page.
        let secondSheet = any.matching(NSPredicate(format: "label CONTAINS 'boppin.de' OR label CONTAINS 'Never Gonna Give You Up'")).firstMatch
        let opened = any.matching(NSPredicate(format: "label == 'bopping' OR identifier == 'prototype-close' OR label CONTAINS 'boppin.de' OR label CONTAINS 'Never Gonna Give You Up'")).firstMatch
        if !opened.waitForExistence(timeout: 10), entry.exists, entry.isHittable {
            // A tap while the sheet still drew was lost on iOS 26.
            mark("tap-again")
            entry.tap()
            _ = opened.waitForExistence(timeout: 10)
        }
        mark(opened.exists ? "opened" : "never-opened")

        switch run.does {
        case .share:
            try? await Task.sleep(for: .seconds(0.7))
            snap(run, "1-card")
            if run.name.hasSuffix("-plain") { keepTree(of: safari, as: "\(run.name)-card") }
            if run.asks.contains("hold=3500") {
                try? await Task.sleep(for: .seconds(1.9))
                snap(run, "2-taking-a-while")
            }
            let seen = secondSheet.waitForExistence(timeout: 25) && copy.waitForExistence(timeout: 5)
            mark(seen ? "sheet-seen" : "sheet-never-seen")
            XCTAssertTrue(seen, "no Second share sheet for \(run.name)")
            try? await Task.sleep(for: .seconds(1.5))
            snap(run, "3-second-sheet")
            if run.name.hasSuffix("-plain") { keepTree(of: safari, as: "\(run.name)-second-sheet") }
            if seen { copy.tap() }
            try? await Task.sleep(for: .seconds(2.5))
            snap(run, "4-after")

        case .leave(let how):
            XCTAssertTrue(bopping.waitForExistence(timeout: 5), "no card for \(run.name)")
            try? await Task.sleep(for: .seconds(0.7))
            snap(run, "1-card")
            mark("leaving")
            switch how {
            case "close":
                if close.exists { close.tap() } else { XCTFail("no ✕ on the card for \(run.name)") }
            case "tap-beside":
                safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3)).tap()
            default:
                if bopping.exists {
                    let from = bopping.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
                    from.press(forDuration: 0.1, thenDragTo: safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.99)))
                }
            }
            let gone = bopping.waitForNonExistence(timeout: 5)
            mark(gone ? "card-gone" : "card-still-there")
            XCTAssertTrue(gone, "the card stayed for \(run.name)")
            try? await Task.sleep(for: .seconds(1.5))
            snap(run, "2-after")

        case .refused(let triesAgain):
            XCTAssertTrue(close.waitForExistence(timeout: 20), "no refusal for \(run.name)")
            try? await Task.sleep(for: .seconds(0.8))
            snap(run, "1-refused")
            keepTree(of: safari, as: "\(run.name)-refused")
            if triesAgain {
                let tryAgain = any.matching(NSPredicate(format: "identifier == 'prototype-try-again'")).firstMatch
                if tryAgain.exists { tryAgain.tap() } else { XCTFail("no Try again for \(run.name)") }
                try? await Task.sleep(for: .seconds(1.5))
                snap(run, "2-tried-again")
            }
            mark("leaving")
            if close.exists { close.tap() }
            let gone = close.waitForNonExistence(timeout: 5)
            mark(gone ? "card-gone" : "card-still-there")
            try? await Task.sleep(for: .seconds(1.5))
            snap(run, "3-after")
        }

        // Whether the person is back in the page with nothing of boppin's over it.
        let share = shareButton(in: safari)
        let back = share.waitForExistence(timeout: 5) && share.isHittable
        mark(back ? "safari-back" : "safari-not-back")
        await tell("record/stop")
        if !back {
            XCTFail("Safari's page isn't back for \(run.name)")
            Self.needsLaunch = true
            safari.terminate()
        }
    }

    @MainActor private func shareButton(in safari: XCUIApplication) -> XCUIElement {
        safari.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'share' OR identifier CONTAINS[c] 'share'")).firstMatch
    }

    /// Opens `page` in Safari and its share sheet, and brings the variant's entry into reach: a share entry by
    /// scrolling the row of apps, the action by opening the list of actions and scrolling to its end. Gives the
    /// entry back, waited for but not asserted.
    @MainActor private func openSafarisShareSheet(on page: URL, in safari: XCUIApplication, showing variant: Variant) -> XCUIElement {
        let first = Self.needsLaunch
        Self.needsLaunch = false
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
        // The page's own title, so the sheet opens over the new page and not the one before it.
        _ = safari.staticTexts["Blade Runner Blues"].waitForExistence(timeout: 15)

        let share = shareButton(in: safari)
        let more = safari.buttons["MoreMenuButton"]
        for _ in 1...2 where !share.waitForExistence(timeout: 10) && more.exists {
            more.tap()
        }
        XCTAssertTrue(share.waitForExistence(timeout: 10), "no Share in Safari")
        share.tap()

        let any = safari.descendants(matching: .any)
        let entry = any.matching(NSPredicate(format: "label == %@", variant.entry)).firstMatch
        if variant.isAction {
            // The half-height sheet shows three actions and View More; the rest are in the list behind it.
            let viewMore = any.matching(NSPredicate(format: "label == 'View More'")).firstMatch
            if viewMore.waitForExistence(timeout: 15) {
                viewMore.tap()
            }
            // An action of a new app goes at the end of the list.
            for _ in 1...8 where !(entry.waitForExistence(timeout: 2) && entry.isHittable) {
                let from = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.8))
                from.press(forDuration: 0.05, thenDragTo: safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3)))
            }
        } else {
            // boppin's own Share entry is in the row every throwaway one is in.
            let boppin = NSPredicate(format: "label == 'boppin'")
            _ = any.matching(boppin).firstMatch.waitForExistence(timeout: 15)
            let row = safari.collectionViews.containing(boppin).firstMatch
            for _ in 1...5 where !(entry.waitForExistence(timeout: 2) && entry.isHittable) && row.exists {
                row.swipeLeft()
            }
            for _ in 1...5 where !(entry.exists && entry.isHittable) && row.exists {
                row.swipeRight()
            }
        }
        return entry
    }

    /// Tells the helper something and waits for its answer: a recording started, the simulator gone dark.
    @MainActor private func tell(_ asked: String) async {
        guard let url = URL(string: "\(helper)/\(asked)") else { return }
        _ = try? await URLSession.shared.data(from: url)
    }

    /// Tells the helper when a step of this test happened, without waiting.
    @MainActor private func mark(_ step: String) {
        let at = String(format: "%.3f", Date().timeIntervalSince1970)
        guard let url = URL(string: "\(helper)/mark?step=\(step)&variant=test&at=\(at)") else { return }
        URLSession.shared.dataTask(with: url).resume()
    }

    /// The screen as it is this moment: the record never stands still for a settled one.
    @MainActor private func snap(_ run: Run, _ moment: String) {
        let shot = XCUIScreen.main.screenshot()
        let name = "\(run.name)-\(moment)"
        let attachment = XCTAttachment(screenshot: shot)
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
        guard let folder = ProcessInfo.processInfo.environment["LOOKED_AT_DIR"] else { return }
        try? shot.pngRepresentation.write(to: URL(fileURLWithPath: folder).appendingPathComponent("\(name).png"))
    }

    /// What XCTest sees of `app`, for finding an element the next run should tap.
    @MainActor private func keepTree(of app: XCUIApplication, as name: String) {
        guard let folder = ProcessInfo.processInfo.environment["LOOKED_AT_DIR"] else { return }
        try? app.debugDescription.write(toFile: "\(folder)/\(name).txt", atomically: true, encoding: .utf8)
    }
}
