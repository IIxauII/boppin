import XCTest

/// PROTOTYPE for #244, never merged: does anything keep boppin's three entries out of the Second share sheet without
/// hiding another app's entry? Shares the helper's page from Safari to the Share entry, which opens the Second share
/// sheet in the way the page's address names, and takes what the sheet lists: as it comes up, along its row of apps
/// and down its list of actions. Then picks Copy, Messages and each stand-in, to see what arrives. Last, shares what
/// music apps share from a stand-in app, to see that the predicate rule still takes each.
/// The run's helper (`../tools/prototype-own-entries/helper.mjs`) serves the page and keeps what everyone tells it.
final class PrototypeOwnEntries: XCTestCase {
    /// Every labelled element on screen at one moment, and the screen's size.
    private struct Look {
        var all: [(label: String, kind: UInt, frame: CGRect)] = []
        var screen = CGRect.zero

        /// Where `label` is on screen. The last of them: a sheet on top comes after the one it covers.
        func place(of label: String) -> CGRect? {
            all.last { $0.label == label && screen.insetBy(dx: 30, dy: 40).contains(CGPoint(x: $0.frame.midX, y: $0.frame.midY)) }?.frame
        }

        /// How far down the row of apps is: where `label`'s tile is, on screen or off it, or else where Messages' is.
        func rowHeight(for label: String) -> CGFloat? {
            let anywhere = all.last { $0.label == label && !$0.frame.isEmpty && $0.frame.midY > 0 && $0.frame.midY < screen.maxY }
            return (anywhere?.frame ?? place(of: "Messages"))?.midY
        }
    }

    private let helper = "http://localhost:8788"
    @MainActor private static var openedOnce = false
    @MainActor private static var safariRan = false

    override func setUpWithError() throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["PROTOTYPE"] == "YES", "the prototype's own workflow alone runs it")
        continueAfterFailure = true
    }

    @MainActor func test1Plain() async { await theSecondShareSheet(way: "plain") }
    @MainActor func test2Excluded() async { await theSecondShareSheet(way: "excluded") }
    @MainActor func test3Marker() async { await theSecondShareSheet(way: "marker") }
    @MainActor func test4Declared() async { await theSecondShareSheet(way: "declared") }
    @MainActor func test5Provider() async { await theSecondShareSheet(way: "provider") }
    @MainActor func test6Second() async { await theSecondShareSheet(way: "second") }

    /// What a music app shares, from the Tele stand-in's app: a link, a text with a link in it, a link and a text.
    @MainActor func test7TheFirstShareSheet() async {
        openEveryAppOnce()
        let host = XCUIApplication(bundleIdentifier: "standin.tele")
        let shares = [("link", "Share a link"), ("text", "Share a text with a link"), ("both", "Share a link and a text")]
        for (name, button) in shares {
            let listing = "first-\(name)-list"
            _ = await ask("run?name=\(listing)")
            if openTheHostsShareSheet(button, in: host) {
                try? await Task.sleep(for: .seconds(2.5))
                await sweep(host, run: listing)
            }
            host.terminate()

            for pick in ["boppin", "Dict stand-in"] {
                let run = "first-\(name)-pick-\(slug(pick))"
                _ = await ask("run?name=\(run)")
                guard openTheHostsShareSheet(button, in: host), let tile = await reach(pick, in: host) else {
                    snap(run, "0-not-in-reach")
                    await mark("not-in-reach", ["label": pick])
                    host.terminate()
                    continue
                }
                snap(run, "1-before-pick")
                tap(tile, in: host)
                if pick == "boppin" {
                    await waitForTheShareEntry(tile: pick, in: host)
                    let shown = await ask("wait?step=sheet-shown&seconds=30") == "seen"
                    XCTAssertTrue(shown, "no Second share sheet for \(run)")
                    try? await Task.sleep(for: .seconds(1.5))
                    snap(run, "2-second-sheet")
                } else {
                    let shown = await ask("wait?step=stand-in-shown&seconds=15") == "seen"
                    XCTAssertTrue(shown, "\(pick) didn't open for \(run)")
                    try? await Task.sleep(for: .seconds(1))
                    snap(run, "2-stand-in")
                }
                host.terminate()
            }
        }

        let safari = XCUIApplication.safari
        let run = "first-safari-list"
        _ = await ask("run?name=\(run)")
        if let page = URL(string: "\(helper)/song?run=\(run)") {
            openSafarisShareSheet(on: page, in: safari)
            try? await Task.sleep(for: .seconds(2.5))
            await sweep(safari, run: run)
        }
        safari.terminate()
        XCUIDevice.shared.press(.home)
    }

    @MainActor private func theSecondShareSheet(way: String) async {
        openEveryAppOnce()
        let safari = XCUIApplication.safari

        let listing = "\(way)-list"
        if await openTheSecondShareSheet(run: listing, way: way, in: safari) {
            await sweep(safari, run: listing)
        }
        safari.terminate()

        for pick in ["Copy", "Messages", "Tele stand-in", "Dict stand-in"] {
            let run = "\(way)-pick-\(slug(pick))"
            guard await openTheSecondShareSheet(run: run, way: way, in: safari) else {
                safari.terminate()
                continue
            }
            guard let place = await reach(pick, in: safari) else {
                snap(run, "1-not-in-reach")
                await mark("not-in-reach", ["label": pick])
                safari.terminate()
                continue
            }
            snap(run, "1-before-pick")
            tap(place, in: safari)
            switch pick {
            case "Copy":
                _ = await ask("wait?step=sheet-ended&seconds=10")
                try? await Task.sleep(for: .seconds(2))
                snap(run, "2-after-copy")
                let pasted = pasteIntoTheAddressField(of: safari)
                snap(run, "3-pasted")
                await mark("pasted", ["value": pasted])
            case "Messages":
                try? await Task.sleep(for: .seconds(6))
                snap(run, "2-messages")
                await tell(look(at: safari), moment: "messages")
            default:
                let shown = await ask("wait?step=stand-in-shown&seconds=12") == "seen"
                await mark(shown ? "pick-opened" : "pick-never-opened", ["label": pick])
                try? await Task.sleep(for: .seconds(1))
                snap(run, "2-stand-in")
            }
            safari.terminate()
        }
        XCUIDevice.shared.press(.home)
    }

    /// Shares the helper's page from Safari to the Share entry and waits for its Second share sheet.
    @MainActor private func openTheSecondShareSheet(run: String, way: String, in safari: XCUIApplication) async -> Bool {
        _ = await ask("run?name=\(run)")
        guard let page = URL(string: "\(helper)/song?run=\(run)&way=\(way)") else { return false }
        openSafarisShareSheet(on: page, in: safari)
        guard let tile = await reach("boppin", in: safari) else {
            snap(run, "0-no-boppin")
            XCTFail("boppin isn't in Safari's share sheet for \(run)")
            return false
        }
        snap(run, "0-first-sheet")
        tap(tile, in: safari)
        await waitForTheShareEntry(tile: "boppin", in: safari)
        let shown = await ask("wait?step=sheet-shown&seconds=30") == "seen"
        if !shown {
            snap(run, "0-no-second-sheet")
            XCTFail("no Second share sheet for \(run)")
        }
        try? await Task.sleep(for: .seconds(1.5))
        return shown
    }

    /// On iOS 26 a tap while the sheet still drew was lost: tapped once more when the Share entry never loaded.
    @MainActor private func waitForTheShareEntry(tile: String, in app: XCUIApplication) async {
        guard await ask("wait?step=loaded&seconds=12") != "seen" else { return }
        if let again = look(at: app).place(of: tile) {
            tap(again, in: app)
        }
        _ = await ask("wait?step=loaded&seconds=15")
    }

    /// The sheet as it comes up, along its row of apps, and down its list of actions: a picture and every labelled
    /// element at each stop.
    @MainActor private func sweep(_ app: XCUIApplication, run: String) async {
        var seen = look(at: app)
        snap(run, "1-as-presented")
        await tell(seen, moment: "1-as-presented")

        if let height = seen.rowHeight(for: "Messages") {
            for stop in 1...4 {
                dragTheRow(at: height, in: app)
                try? await Task.sleep(for: .seconds(0.7))
                seen = look(at: app)
                snap(run, "2-row-\(stop)")
                await tell(seen, moment: "2-row-\(stop)")
            }
        }

        // The half-height sheet shows a few actions and View More; the rest are in the list behind it.
        if let more = seen.place(of: "View More") {
            tap(more, in: app)
        } else {
            dragUp(in: app)
        }
        for stop in 1...4 {
            try? await Task.sleep(for: .seconds(0.9))
            seen = look(at: app)
            snap(run, "3-actions-\(stop)")
            await tell(seen, moment: "3-actions-\(stop)")
            dragUp(in: app)
        }
    }

    /// Where `label` is on screen, once the row of apps has been dragged far enough to show it.
    @MainActor private func reach(_ label: String, in app: XCUIApplication, drags: Int = 6) async -> CGRect? {
        var seen = look(at: app)
        // The sheet draws its apps a moment after it opens.
        for _ in 1...12 where seen.rowHeight(for: label) == nil {
            try? await Task.sleep(for: .seconds(1))
            seen = look(at: app)
        }
        if let place = seen.place(of: label) { return place }
        guard drags > 0, let height = seen.rowHeight(for: label) else { return nil }
        for _ in 1...drags {
            dragTheRow(at: height, in: app)
            try? await Task.sleep(for: .seconds(0.7))
            seen = look(at: app)
            if let place = seen.place(of: label) { return place }
        }
        return nil
    }

    @MainActor private func look(at app: XCUIApplication) -> Look {
        var seen = Look()
        guard let root = try? app.snapshot() else { return seen }
        seen.screen = root.frame
        func walk(_ one: any XCUIElementSnapshot) {
            if !one.label.isEmpty {
                seen.all.append((one.label, one.elementType.rawValue, one.frame))
            }
            for child in one.children {
                walk(child)
            }
        }
        walk(root)
        return seen
    }

    /// By its place on screen: under a share entry XCTest has called an element not hittable that was on screen.
    @MainActor private func tap(_ place: CGRect, in app: XCUIApplication) {
        app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: place.midX, dy: place.midY)).tap()
    }

    @MainActor private func dragTheRow(at height: CGFloat, in app: XCUIApplication) {
        let corner = app.coordinate(withNormalizedOffset: .zero)
        corner.withOffset(CGVector(dx: 330, dy: height)).press(forDuration: 0.05, thenDragTo: corner.withOffset(CGVector(dx: 90, dy: height)))
    }

    @MainActor private func dragUp(in app: XCUIApplication) {
        let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.8))
        from.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3)))
    }

    /// Opened once, so the share sheet lists each app's entries.
    @MainActor private func openEveryAppOnce() {
        guard !Self.openedOnce else { return }
        Self.openedOnce = true
        for app in [XCUIApplication(bundleIdentifier: "standin.tele"), XCUIApplication(bundleIdentifier: "standin.dict"), XCUIApplication()] {
            app.launch()
            _ = app.wait(for: .runningForeground, timeout: 60)
            app.terminate()
        }
    }

    @MainActor private func openTheHostsShareSheet(_ button: String, in host: XCUIApplication) -> Bool {
        host.launch()
        let share = host.buttons[button]
        guard share.waitForExistence(timeout: 30) else {
            XCTFail("no \"\(button)\" in the stand-in's app")
            return false
        }
        share.tap()
        return true
    }

    @MainActor private func openSafarisShareSheet(on page: URL, in safari: XCUIApplication) {
        safari.launch()
        safari.open(page)
        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 60), "Safari didn't open the page")
        if !Self.safariRan {
            Self.safariRan = true
            _ = safari.cells["resumeBrowsingItemIdentifierContent"].waitForNonExistence(timeout: 20)
            for _ in 1...4 {
                let firstLaunch = [safari.buttons["Continue"], safari.buttons["Not Now"], safari.buttons["xmark.circle.fill"]]
                guard let button = firstLaunch.first(where: { $0.waitForExistence(timeout: 3) }) else { break }
                button.tap()
            }
        }
        // The page's own title, so the sheet opens over the new page and not the one before it.
        _ = safari.staticTexts["Blade Runner Blues"].waitForExistence(timeout: 20)

        let share = safari.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'share' OR identifier CONTAINS[c] 'share'")).firstMatch
        let more = safari.buttons["MoreMenuButton"]
        for _ in 1...2 where !share.waitForExistence(timeout: 10) && more.exists {
            more.tap()
        }
        XCTAssertTrue(share.waitForExistence(timeout: 10), "no Share in Safari")
        share.tap()
    }

    /// As the live test's: pastes the clipboard into Safari's address field with the edit menu's Paste, which goes
    /// nowhere, and gives back the field's text.
    @MainActor private func pasteIntoTheAddressField(of safari: XCUIApplication) -> String {
        let field = safari.textFields.matching(NSPredicate(format: "identifier == 'URL' OR label == 'Address'")).firstMatch
        let bar = safari.descendants(matching: .any).matching(NSPredicate(format: "identifier IN {'TabBarItemTitle', 'URL'} OR label == 'Address'")).firstMatch
        for _ in 1...2 where !field.waitForExistence(timeout: 3) && bar.exists {
            bar.tap()
        }
        guard field.waitForExistence(timeout: 5) else { return "no address field" }
        let pasteItem = safari.menuItems["Paste"]
        for _ in 1...3 where !pasteItem.exists {
            field.tap()
            _ = pasteItem.waitForExistence(timeout: 3)
        }
        guard pasteItem.exists else { return "no Paste in the edit menu" }
        pasteItem.tap()
        return field.value as? String ?? ""
    }

    private func slug(_ label: String) -> String {
        label.lowercased().replacingOccurrences(of: " ", with: "-")
    }

    /// Asks the helper something and waits for its answer.
    @MainActor private func ask(_ asked: String) async -> String {
        guard let url = URL(string: "\(helper)/\(asked)") else { return "" }
        var request = URLRequest(url: url)
        request.timeoutInterval = 90
        guard let (said, _) = try? await URLSession.shared.data(for: request) else { return "" }
        return String(decoding: said, as: UTF8.self)
    }

    @MainActor private func mark(_ step: String, _ values: [String: String] = [:]) async {
        guard var address = URLComponents(string: "\(helper)/mark") else { return }
        address.queryItems = [URLQueryItem(name: "step", value: step), URLQueryItem(name: "who", value: "test")]
            + values.map { URLQueryItem(name: $0.key, value: $0.value) }
        guard let url = address.url else { return }
        _ = try? await URLSession.shared.data(from: url)
    }

    /// Tells the helper every labelled element of one moment, with its place.
    @MainActor private func tell(_ seen: Look, moment: String) async {
        guard let url = URL(string: "\(helper)/seen?moment=\(moment)") else { return }
        let elements: [[String: Any]] = seen.all.prefix(700).map { one in
            [
                "label": String(one.label.prefix(80)),
                "kind": one.kind,
                "at": [one.frame.minX, one.frame.minY, one.frame.width, one.frame.height].map { Int($0.rounded()) },
            ]
        }
        let said: [String: Any] = ["screen": [Int(seen.screen.width), Int(seen.screen.height)], "elements": elements]
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.httpBody = try? JSONSerialization.data(withJSONObject: said)
        _ = try? await URLSession.shared.data(for: request)
    }

    /// The screen as it is this moment.
    @MainActor private func snap(_ run: String, _ moment: String) {
        let shot = XCUIScreen.main.screenshot()
        let name = "\(run)-\(moment)"
        let attachment = XCTAttachment(screenshot: shot)
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
        guard let folder = ProcessInfo.processInfo.environment["LOOKED_AT_DIR"] else { return }
        try? shot.pngRepresentation.write(to: URL(fileURLWithPath: folder).appendingPathComponent("\(name).png"))
    }
}
