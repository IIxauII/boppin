import XCTest

/// PROTOTYPE for #242, never merged: does a see-through, full-screen share entry hold on iOS 26 and 27?
/// Shares the helper's page from Safari to one throwaway extension (`PrototypeTop/` and its siblings), which draws
/// the small card over a clear view, and takes what a person would see: the card over the page, the Second share
/// sheet over it, and the page after the card left. The run's helper
/// (`../tools/prototype-see-through/helper.mjs`) serves the page, records a clip per run and keeps what the
/// extension says of how iOS presented it.
///
/// One pass per variant, named in `VARIANT`: iOS lists one share entry per app, so the workflow installs the
/// boppin app with that variant's extension alone.
final class PrototypeSeeThrough: XCTestCase {
    private enum Variant: String {
        case top, attr, ffx, none, action

        /// The entry's name in Safari's share sheet. A share entry's tile is named for the app, whatever its own
        /// `CFBundleDisplayName` says: "bop top", installed alone, showed as "boppin".
        var entry: String {
            self == .action ? "Bop action" : "boppin"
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
        /// What the shared address asks of the extension, as `SeeThrough.Asks` reads it.
        let asks: String
        let does: Does
        var dark = false
    }

    private let helper = "http://localhost:8788"
    @MainActor private static var needsLaunch = true

    private var variant: Variant {
        Variant(rawValue: ProcessInfo.processInfo.environment["VARIANT"] ?? "") ?? .action
    }

    override func setUpWithError() throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["PROTOTYPE"] == "YES", "the prototype's own workflow alone runs it")
        continueAfterFailure = true
    }

    /// As it comes, and once more with every superview made clear.
    @MainActor func test1HowItIsPresented() async {
        await go([
            Run(name: "plain", asks: "hold=3500", does: .share),
            Run(name: "clear", asks: "hold=1200&clear=1", does: .share),
        ])
    }

    @MainActor func test2HowTheCardLeaves() async throws {
        try await skipUnlessWorthTheDetail()
        await go(["close", "tap-beside", "drag-down"].map { how in
            Run(name: "leave-by-\(how)", asks: "hold=9000", does: .leave(by: how))
        })
    }

    @MainActor func test3Refused() async throws {
        try await skipUnlessWorthTheDetail()
        await go([
            Run(name: "refused", asks: "named=paste/v1/bops/not-a-song", does: .refused(triesAgain: false)),
            Run(name: "refused-try-again", asks: "named=paste/v1/bops/music-app-not-answering", does: .refused(triesAgain: true)),
        ])
    }

    /// The Second share sheet's header and what is under it.
    @MainActor func test4TheSecondShareSheet() async throws {
        try await skipUnlessWorthTheDetail()
        await go([
            Run(name: "header-none", asks: "hold=600&header=none", does: .share),
            Run(name: "header-title", asks: "hold=600&header=title", does: .share),
            Run(name: "dim-kept", asks: "hold=600&dim=keep", does: .share),
        ])
    }

    @MainActor func test5Dark() async throws {
        try await skipUnlessWorthTheDetail()
        await go([
            Run(name: "dark", asks: "hold=3500", does: .share, dark: true),
            Run(name: "dark-refused", asks: "named=paste/v1/bops/music-app-not-answering", does: .refused(triesAgain: false), dark: true),
        ])
    }

    /// What lies between the card and the music app's share sheet, which stays open under a full-screen entry.
    @MainActor func test6Backdrops() async throws {
        try await skipUnlessWorthTheDetail()
        await go([
            Run(name: "scrim-dark", asks: "hold=3500&scrim=dark", does: .share),
            Run(name: "scrim-blur", asks: "hold=3500&scrim=blur", does: .share),
            Run(name: "scrim-none", asks: "hold=3500&scrim=none", does: .share),
            Run(name: "card-tall", asks: "hold=3500&card=tall", does: .share),
            Run(name: "card-tall-blur", asks: "hold=3500&card=tall&scrim=blur", does: .share),
            Run(name: "scrim-blur-refused", asks: "named=paste/v1/bops/music-app-not-answering&scrim=blur", does: .refused(triesAgain: false)),
            Run(name: "card-tall-refused", asks: "named=paste/v1/bops/music-app-not-answering&card=tall", does: .refused(triesAgain: false)),
        ])
    }

    /// The detail is for the action, and for the first share entry that came up full screen: the helper knows
    /// from what the extensions told it.
    @MainActor private func skipUnlessWorthTheDetail() async throws {
        let said = await ask("detail?variant=\(variant.rawValue)")
        try XCTSkipUnless(said == "yes", "no detail for \(variant.rawValue): \(said)")
    }

    @MainActor private func go(_ runs: [Run]) async {
        let app = XCUIApplication()
        // Opened once, so the share sheet lists boppin's entries.
        app.launch()
        let safari = XCUIApplication.safari
        Self.needsLaunch = true
        for run in runs {
            if run.dark { _ = await ask("appearance?to=dark") }
            await once(Run(name: "\(variant.rawValue)-\(run.name)", asks: run.asks, does: run.does, dark: run.dark), safari: safari)
            if run.dark { _ = await ask("appearance?to=light") }
        }
        _ = await ask("record/stop")
        app.terminate()
        safari.terminate()
        XCUIDevice.shared.press(.home)
    }

    @MainActor private func once(_ run: Run, safari: XCUIApplication) async {
        _ = await ask("run?name=\(run.name)")
        guard let page = URL(string: "\(helper)/song?run=\(run.name)&\(run.asks)") else { return }
        let entry = shareSheetWithTheEntry(on: page, in: safari)
        if run.name.hasSuffix("-plain") { keepTree(of: safari, as: "\(run.name)-first-sheet") }
        guard entry.exists, entry.isHittable else {
            snap(run, "0-no-entry")
            XCTFail("\(variant.entry) isn't in Safari's share sheet for \(run.name)")
            Self.needsLaunch = true
            safari.terminate()
            return
        }
        snap(run, "0-first-sheet")

        _ = await ask("record/start?name=\(run.name)")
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
        if !opened.waitForExistence(timeout: 12), entry.exists, entry.isHittable {
            // A tap while the sheet still drew was lost on iOS 26.
            mark("tap-again")
            entry.tap()
            _ = opened.waitForExistence(timeout: 12)
        }
        mark(opened.exists ? "opened" : "never-opened")

        switch run.does {
        case .share:
            // A new process took seven seconds to start on the simulator: the card is taken once it says bopping.
            if bopping.exists {
                snap(run, "1-card")
                if run.name.hasSuffix("-plain") { keepTree(of: safari, as: "\(run.name)-card") }
            }
            let takingAWhile = any.matching(NSPredicate(format: "label BEGINSWITH 'Your music app'")).firstMatch
            if run.asks.contains("hold=3500"), takingAWhile.waitForExistence(timeout: 4) {
                snap(run, "2-taking-a-while")
            }
            let seen = secondSheet.waitForExistence(timeout: 25) && copy.waitForExistence(timeout: 5)
            mark(seen ? "sheet-seen" : "sheet-never-seen")
            XCTAssertTrue(seen, "no Second share sheet for \(run.name)")
            try? await Task.sleep(for: .seconds(1.5))
            snap(run, "3-second-sheet")
            if run.name.hasSuffix("-plain") { keepTree(of: safari, as: "\(run.name)-second-sheet") }
            // Tapped by its place: under a share entry on iOS 26 XCTest called it not hittable, though it was on screen.
            if seen { copy.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.35)).tap() }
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
            // The ✕ beside "bopping" is a Close too: the refusal's is there once "bopping" has gone.
            let refused = bopping.waitForNonExistence(timeout: 20) && close.waitForExistence(timeout: 10)
            XCTAssertTrue(refused, "no refusal for \(run.name)")
            try? await Task.sleep(for: .seconds(0.8))
            snap(run, "1-refused")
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

        // Whether the person is back in the page with no sheet over it: both share sheets have a Copy, and Safari
        // keeps its Share behind More where its toolbar is short.
        let back = copy.waitForNonExistence(timeout: 6) && !close.exists && !bopping.exists
        mark(back ? "safari-back" : "safari-not-back")
        _ = await ask("record/stop")
        if !back {
            snap(run, "9-not-back")
            XCTFail("Safari's page isn't back for \(run.name)")
            Self.needsLaunch = true
            safari.terminate()
        }
    }

    /// Opens `page` in Safari and its share sheet, and brings the variant's entry into reach: a share entry in the
    /// row of apps, the action by opening the list of actions and scrolling to its end. Gives the entry back,
    /// waited for but not asserted.
    @MainActor private func shareSheetWithTheEntry(on page: URL, in safari: XCUIApplication) -> XCUIElement {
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

        let share = safari.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'share' OR identifier CONTAINS[c] 'share'")).firstMatch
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
        } else if entry.waitForExistence(timeout: 15) {
            // A new share entry goes at the end of the row of apps, off a small screen. Dragged by its place on
            // screen: a swipe on the row's collection view failed, its visible frame empty.
            let height = entry.frame.midY
            let corner = safari.coordinate(withNormalizedOffset: .zero)
            for _ in 1...4 where !entry.isHittable {
                corner.withOffset(CGVector(dx: 330, dy: height)).press(forDuration: 0.05, thenDragTo: corner.withOffset(CGVector(dx: 90, dy: height)))
            }
        }
        return entry
    }

    /// Asks the helper something and waits for its answer: a recording started, the simulator gone dark.
    @MainActor private func ask(_ asked: String) async -> String {
        guard let url = URL(string: "\(helper)/\(asked)"), let (said, _) = try? await URLSession.shared.data(from: url) else { return "" }
        return String(decoding: said, as: UTF8.self)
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
