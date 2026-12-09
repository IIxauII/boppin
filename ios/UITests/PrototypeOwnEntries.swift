import XCTest

/// PROTOTYPE for #244, never merged: does anything keep boppin's three entries out of the Second share sheet without
/// hiding another app's entry? Shares the helper's page from Safari to the Share entry, which opens the Second share
/// sheet in the way the page's address names, and takes what the sheet lists: as it comes up, along its row of apps
/// and down its list of actions. Then picks Copy, a system app's entry and each stand-in, to see what arrives. Last,
/// shares what music apps share from a stand-in app, to see that the predicate rule still takes each.
/// The run's helper (`../tools/prototype-own-entries/helper.mjs`) serves the page and keeps what everyone tells it.
final class PrototypeOwnEntries: XCTestCase {
    private let helper = "http://localhost:8788"
    /// The entries a sweep counts at each stop.
    private let counted = [
        "boppin", "Open in boppin", "Share boppin link", "Tele stand-in", "Dict stand-in",
        "Copy", "Messages", "Mail", "Reminders", "AirDrop",
    ]
    private let tiles = ["Reminders", "Tele stand-in", "Dict stand-in", "boppin", "News", "Messages", "Safari"]
    private let screen = CGRect(x: 0, y: 0, width: 402, height: 874)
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
    @MainActor func test8Item() async { await theSecondShareSheet(way: "item") }

    /// What the sheet's completion handler names a picked entry: another app's, then boppin's own Share entry. They
    /// are the names `excludedActivityTypes` was given.
    @MainActor func test9ActivityTypes() async {
        openEveryAppOnce()
        let safari = XCUIApplication.safari
        var run = "types-pick-dict-stand-in"
        if await openTheSecondShareSheet(run: run, way: "plain", in: safari), let place = await reach("Dict stand-in", in: safari) {
            tap(place, in: safari)
            let done = safari.descendants(matching: .any).matching(NSPredicate(format: "identifier == 'stand-in-done'")).firstMatch
            if await theStandInShows(in: safari), done.waitForExistence(timeout: 10) {
                done.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
                _ = await ask("wait?step=sheet-ended&seconds=20")
                snap(run, "2-after-done")
            }
        }
        safari.terminate()

        run = "types-pick-boppin"
        if await openTheSecondShareSheet(run: run, way: "plain", in: safari) {
            // The first sheet's tile is still in the tree, under the Second share sheet and before its tile.
            var mine = places(of: "boppin", in: safari)
            for _ in 1...5 where mine.count >= 4 && onScreen(Array(mine.suffix(1))) == nil {
                dragTheRow(at: mine[mine.count - 1].midY, in: safari)
                try? await Task.sleep(for: .seconds(0.8))
                mine = places(of: "boppin", in: safari)
            }
            if mine.count >= 4, let place = onScreen(Array(mine.suffix(1))) {
                snap(run, "1-before-pick")
                // A name of its own for what the Share entry opened from the Second share sheet tells.
                _ = await ask("run?name=\(run)-nested")
                tap(place, in: safari)
                let shown = await ask("wait?step=sheet-shown&seconds=45") == "seen"
                try? await Task.sleep(for: .seconds(2))
                snap(run, "2-nested")
                if shown, let copy = onScreen(places(of: "Copy", in: safari)) {
                    tap(copy, in: safari)
                    try? await Task.sleep(for: .seconds(8))
                    snap(run, "3-after-copy")
                }
            } else {
                snap(run, "1-not-in-reach")
                await mark("not-in-reach", ["label": "boppin"])
            }
        }
        safari.terminate()
        XCUIDevice.shared.press(.home)
    }

    /// What a music app shares, from the Tele stand-in's app: a link, a text with a link in it, a link and a text.
    @MainActor func test7TheFirstShareSheet() async {
        openEveryAppOnce()
        let host = XCUIApplication(bundleIdentifier: "standin.tele")
        let shares = [("link", "Share a link"), ("text", "Share a text with a link"), ("both", "Share a link and a text")]
        for (name, button) in shares {
            let listing = "first-\(name)-list"
            _ = await ask("run?name=\(listing)")
            if await openTheHostsShareSheet(button, in: host) {
                _ = await sweep(host, run: listing)
            }
            host.terminate()

            for pick in ["boppin", "Dict stand-in"] {
                let run = "first-\(name)-pick-\(slug(pick))"
                _ = await ask("run?name=\(run)")
                guard await openTheHostsShareSheet(button, in: host), let tile = await reach(pick, in: host) else {
                    snap(run, "0-not-in-reach")
                    await mark("not-in-reach", ["label": pick])
                    host.terminate()
                    continue
                }
                snap(run, "1-before-pick")
                tap(tile, in: host)
                if pick == "boppin" {
                    await waitForTheShareEntry(tile: pick, in: host)
                    let shown = await theSecondShareSheetShows(in: host)
                    XCTAssertTrue(shown, "no Second share sheet for \(run)")
                    try? await Task.sleep(for: .seconds(1.5))
                    snap(run, "2-second-sheet")
                } else {
                    let shown = await theStandInShows(in: host)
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
            openTheSheetInSafari(on: page, in: safari)
            try? await Task.sleep(for: .seconds(2))
            _ = await sweep(safari, run: run)
        }
        safari.terminate()
        XCUIDevice.shared.press(.home)
    }

    @MainActor private func theSecondShareSheet(way: String) async {
        openEveryAppOnce()
        let safari = XCUIApplication.safari

        let listing = "\(way)-list"
        var listed = Set<String>()
        if await openTheSecondShareSheet(run: listing, way: way, in: safari) {
            listed = await sweep(safari, run: listing)
        }
        safari.terminate()

        for pick in ["Copy", "Messages", "Reminders", "Tele stand-in", "Dict stand-in"] {
            let run = "\(way)-pick-\(slug(pick))"
            guard listed.contains(pick) else {
                _ = await ask("run?name=\(run)")
                await mark("not-listed", ["label": pick])
                continue
            }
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
            await mark("picking", ["label": pick, "at": "\(Int(place.midX)),\(Int(place.midY))"])
            tap(place, in: safari)
            switch pick {
            case "Copy":
                _ = await ask("wait?step=sheet-ended&seconds=10")
                try? await Task.sleep(for: .seconds(2))
                snap(run, "2-after-copy")
                let pasted = pasteIntoTheAddressField(of: safari)
                snap(run, "3-pasted")
                await mark("pasted", ["value": pasted])
            case "Messages", "Reminders":
                let opened = safari.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'boppin.de/s/' OR value CONTAINS 'boppin.de/s/'")).firstMatch
                await mark(opened.waitForExistence(timeout: 40) ? "pick-opened" : "pick-never-opened", ["label": pick])
                try? await Task.sleep(for: .seconds(2))
                snap(run, "2-\(slug(pick))")
                await tell([:], snapshot: snapshot(of: safari), moment: slug(pick))
            default:
                let shown = await theStandInShows(in: safari)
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
        openTheSheetInSafari(on: page, in: safari)
        guard let tile = await reach("boppin", in: safari) else {
            snap(run, "0-no-boppin")
            XCTFail("boppin isn't in Safari's share sheet for \(run)")
            return false
        }
        snap(run, "0-first-sheet")
        tap(tile, in: safari)
        await waitForTheShareEntry(tile: "boppin", in: safari)
        let shown = await theSecondShareSheetShows(in: safari)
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
        let opened = app.descendants(matching: .any).matching(NSPredicate(format: "label == 'bopping' OR label CONTAINS 'boppin.de' OR label CONTAINS 'Never Gonna Give You Up'")).firstMatch
        guard !opened.exists else { return }
        if let again = onScreen(places(of: tile, in: app)) {
            await mark("tap-again", ["label": tile])
            tap(again, in: app)
        }
        _ = await ask("wait?step=loaded&seconds=15")
    }

    /// The Share entry says so itself; should its word not arrive, the sheet names the short link's host or the song.
    @MainActor private func theSecondShareSheetShows(in app: XCUIApplication) async -> Bool {
        if await ask("wait?step=sheet-shown&seconds=30") == "seen" { return true }
        let there = secondSheet(in: app).exists
        await mark(there ? "second-sheet-seen-unsaid" : "second-sheet-never-seen")
        return there
    }

    @MainActor private func secondSheet(in app: XCUIApplication) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'boppin.de' OR label CONTAINS 'Never Gonna Give You Up'")).firstMatch
    }

    @MainActor private func theStandInShows(in app: XCUIApplication) async -> Bool {
        if await ask("wait?step=stand-in-shown&seconds=45") == "seen" { return true }
        return app.descendants(matching: .any).matching(NSPredicate(format: "identifier == 'stand-in-done'")).firstMatch.exists
    }

    /// The sheet as it comes up, along its row of apps, and down its list of actions: a picture and a count of the
    /// entries at each stop. Gives back every counted entry seen at any stop.
    @MainActor private func sweep(_ app: XCUIApplication, run: String) async -> Set<String> {
        var listed = Set<String>()
        listed.formUnion(await stop(app, run: run, moment: "1-as-presented"))

        if let height = rowHeight(in: app) {
            for drag in 1...3 {
                dragTheRow(at: height, in: app)
                try? await Task.sleep(for: .seconds(0.8))
                listed.formUnion(await stop(app, run: run, moment: "2-row-\(drag)"))
            }
        }

        // The half-height sheet shows a few actions and View More; the rest are in the list behind it.
        if let more = onScreen(places(of: "View More", in: app)) {
            tap(more, in: app)
        } else {
            dragUp(in: app)
        }
        for drag in 1...3 {
            try? await Task.sleep(for: .seconds(1))
            listed.formUnion(await stop(app, run: run, moment: "3-actions-\(drag)"))
            dragUp(in: app)
        }
        return listed
    }

    @MainActor private func stop(_ app: XCUIApplication, run: String, moment: String) async -> Set<String> {
        snap(run, moment)
        var count: [String: [CGRect]] = [:]
        for label in counted {
            count[label] = places(of: label, in: app)
        }
        await tell(count, snapshot: snapshot(of: app), moment: moment)
        return Set(count.filter { onScreen($0.value) != nil }.keys)
    }

    /// Where every element labelled `label` is, the ones on top last. Asked for by label: an app's whole snapshot
    /// gives a share sheet's elements by their place in the sheet, not on screen, and in Safari on iOS 27 none.
    @MainActor private func places(of label: String, in app: XCUIApplication) -> [CGRect] {
        let found = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).allElementsBoundByIndex
        var all: [CGRect] = []
        // One that went between the two questions ends the test when asked for its place.
        for one in found where one.exists {
            let place = one.frame
            if !place.isEmpty { all.append(place) }
        }
        return all
    }

    private func onScreen(_ places: [CGRect]) -> CGRect? {
        places.last { screen.insetBy(dx: 16, dy: 40).contains(CGPoint(x: $0.midX, y: $0.midY)) }
    }

    @MainActor private func rowHeight(in app: XCUIApplication) -> CGFloat? {
        for tile in tiles {
            if let place = onScreen(places(of: tile, in: app)) { return place.midY }
        }
        return nil
    }

    /// Where `label` is on screen, once the row of apps has been dragged far enough to show it.
    @MainActor private func reach(_ label: String, in app: XCUIApplication, drags: Int = 5) async -> CGRect? {
        var height: CGFloat?
        // The sheet draws its apps a moment after it opens.
        for _ in 1...10 {
            let all = places(of: label, in: app)
            if let place = onScreen(all) {
                try? await Task.sleep(for: .seconds(0.8))
                return onScreen(places(of: label, in: app)) ?? place
            }
            // Off the row's end, the tile is in the tree with its place; further off it isn't, and another tile says
            // how far down the row is.
            if let offTheEnd = all.last, offTheEnd.midY > 40, offTheEnd.midY < screen.maxY - 40 {
                height = offTheEnd.midY
            } else {
                height = rowHeight(in: app)
            }
            if height != nil { break }
            try? await Task.sleep(for: .seconds(1))
        }
        guard let height, drags > 0 else { return nil }
        for _ in 1...drags {
            dragTheRow(at: height, in: app)
            try? await Task.sleep(for: .seconds(0.8))
            if let place = onScreen(places(of: label, in: app)) { return place }
        }
        return nil
    }

    /// The app's whole snapshot, for the labels alone: its places are the sheet's own.
    @MainActor private func snapshot(of app: XCUIApplication) -> [String] {
        var labels: [String] = []
        guard let root = try? app.snapshot() else { return labels }
        func walk(_ one: any XCUIElementSnapshot) {
            if !one.label.isEmpty {
                labels.append("\(one.elementType.rawValue) \(one.label.prefix(80))")
            }
            for child in one.children {
                walk(child)
            }
        }
        walk(root)
        return Array(labels.prefix(500))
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

    /// Opens the stand-in app's share sheet and waits until it has drawn its entries.
    @MainActor private func openTheHostsShareSheet(_ button: String, in host: XCUIApplication) async -> Bool {
        host.launch()
        let share = host.buttons[button]
        guard share.waitForExistence(timeout: 30) else {
            XCTFail("no \"\(button)\" in the stand-in's app")
            return false
        }
        share.tap()
        _ = host.staticTexts["Copy"].waitForExistence(timeout: 20)
        try? await Task.sleep(for: .seconds(2))
        return true
    }

    @MainActor private func openTheSheetInSafari(on page: URL, in safari: XCUIApplication) {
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
        _ = safari.staticTexts["Copy"].waitForExistence(timeout: 20)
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

    /// Tells the helper one moment's count, each entry with every place it has on screen or off it, and the labels
    /// of the app's whole snapshot.
    @MainActor private func tell(_ count: [String: [CGRect]], snapshot: [String], moment: String) async {
        guard let url = URL(string: "\(helper)/seen?moment=\(moment)") else { return }
        var places: [String: [[Int]]] = [:]
        for (label, all) in count {
            places[label] = all.map { one in [Int(one.minX), Int(one.minY), Int(one.width), Int(one.height)] }
        }
        let said: [String: Any] = ["count": places, "snapshot": snapshot]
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
