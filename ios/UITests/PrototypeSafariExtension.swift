import UIKit
import XCTest

/// PROTOTYPE for #387, never merged: what a Safari web extension of boppin's does with a music app's page on a
/// simulator. Nothing here asserts: each step takes the screen (`looked-at/`), a screen's elements where the next
/// step has to find one (`trees/`), and tells the run's helper (`../tools/prototype-safari-extension/helper.mjs`)
/// what it did and which app ended in front, beside what the extension, the boppin app and the stand-in app tell it
/// themselves (`notes.jsonl`). The tests run in the order of their names, and later ones count on the extension
/// turned on by earlier ones.
///
/// No real music app can be on a runner, and a build signed for no team can't claim an https address: Maps' https
/// link stands for the Saved music app's song link (an installed app takes it), the stand-in app's own scheme for a
/// music app's scheme, and the helper's /song page for the sender's music app's web page.
final class PrototypeSafariExtension: XCTestCase {
    private let helper = "http://localhost:8788"
    private static let standInID = "standin.music"
    private static let apps = [
        ("boppin", "boppin"), ("stand-in", standInID), ("Maps", "com.apple.Maps"), ("Safari", "com.apple.mobilesafari"),
        ("Settings", "com.apple.Preferences"),
    ]
    private let maps = "https://maps.apple.com/?q=Brandenburg+Gate"
    private let scheme = "standin-music://song/blade-runner-blues"

    override func setUpWithError() throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["PROTOTYPE"] == "YES", "the prototype's own workflow alone runs it")
        continueAfterFailure = true
    }

    // MARK: - Where a link goes without the extension

    @MainActor func test1Baselines() {
        if let page = URL(string: "\(helper)/start") {
            XCUIApplication.warmUpSafari(on: page)
        }
        fromChat("1-baseline-chat-maps", page: "\(maps)&by=chat")
        fromChat("1-baseline-chat-web", page: "\(helper)/landed?by=chat")
        fromChat("1-baseline-chat-tap-on-page", page: song(["tap": "\(maps)&by=tap-on-page"]), tap: "Open in the app")
        fromChat("1-baseline-chat-page-script-maps", page: song(["page-sends": "\(maps)&by=page-script"]))
        fromChat("1-baseline-chat-page-script-scheme", page: song(["page-sends": "\(scheme)?by=page-script"]))
        typed("1-baseline-typed-maps", "\(maps)&by=typed")
    }

    // MARK: - Turning it on

    /// Where the boppin app's own call opens Settings, and every step from there to the extension turned on.
    @MainActor func test2aTurnOn() {
        if !Self.quick {
            let state = boppinSays("2a-turn-on-0-state-before", tapping: "State")
            mark("turn on: the boppin app read the extension's state", ["said": state])
        }
        let settings = openExtensionSettings(step: "2a-turn-on")
        let toggle = settings.switches.matching(NSPredicate(format: "label BEGINSWITH[c] 'Allow Extension' OR label ==[c] 'boppin'")).firstMatch
        if !toggle.waitForExistence(timeout: 5) {
            mark("turn on: no Allow Extension switch found")
            tree("2a-turn-on-9-no-switch", of: settings)
            return
        }
        mark("turn on: the switch", ["label": toggle.label, "value": "\(toggle.value ?? "nil")"])
        if "\(toggle.value ?? "")" != "1" {
            tapSwitch(toggle)
        }
        Thread.sleep(forTimeInterval: 2)
        snap("2a-turn-on-9-switched")
        tree("2a-turn-on-9-switched", of: settings)
        mark("turn on: switched", ["value": "\(toggle.value ?? "nil")"])
        guard !Self.quick else {
            endOthers()
            return
        }
        let after = boppinSays("2a-turn-on-10-state-after", tapping: "State")
        mark("turn on: the boppin app read the extension's state", ["said": after])
        endOthers()
    }

    /// The first music app page after turning it on: what Safari shows, and the way to allow the extension there.
    @MainActor func test2bFirstPage() {
        fromChat("2b-first-page", page: song(["send": "location", "to": "\(maps)&by=first-page"]), frames: 12, keep: true)
        let safari = XCUIApplication.safari
        guard safari.state == .runningForeground else {
            mark("first page: Safari isn't in front", ["front": front()])
            endOthers()
            return
        }
        tree("2b-first-page-2-safari", of: safari)
        // Safari's page menu, where the extension's item shows its badge, then the extension's own item.
        let menu = tapAny(["PageFormatMenuButton", "Page Menu", "Page Settings", "Website Settings", "Extensions", "puzzlepiece.extension", "MoreMenuButton", "More"], in: safari, wait: 4)
        Thread.sleep(forTimeInterval: 2)
        snap("2b-first-page-3-menu")
        tree("2b-first-page-3-menu", of: safari)
        mark("first page: the page menu", ["tapped": menu ?? "nothing found"])
        let item = tapAny(["boppin"], in: safari, wait: 4)
        Thread.sleep(forTimeInterval: 2)
        snap("2b-first-page-4-extension")
        tree("2b-first-page-4-extension", of: safari)
        mark("first page: the extension's item", ["tapped": item ?? "nothing found"])
        // "Always Allow…" leads to a second question, whose choices are taken before one is picked.
        let allowed = tapAny(["Always Allow…", "Always Allow...", "Allow for One Day"], in: safari, wait: 4)
        Thread.sleep(forTimeInterval: 2)
        snap("2b-first-page-5-allowed")
        tree("2b-first-page-5-allowed", of: safari)
        mark("first page: allowed", ["tapped": allowed ?? "nothing found"])
        let second = tapAny(["Always Allow on Every Website", "Always Allow on This Website", "Always Allow"], in: safari, wait: 4)
        Thread.sleep(forTimeInterval: 1.5)
        snap("2b-first-page-5b-allowed-again")
        tree("2b-first-page-5b-allowed-again", of: safari)
        mark("first page: the second question", ["tapped": second ?? "nothing found"])
        Self.allowedInSafari = allowed != nil
        burst("2b-first-page-6-after", frames: Self.quick ? 6 : 24, every: 0.5)
        mark("first page: ended", ["front": front()])
        endOthers()
    }

    /// QUICK=YES skips what earlier runs on this iOS answered: the boppin app's reads and its call into Settings.
    private static var quick: Bool { ProcessInfo.processInfo.environment["QUICK"] == "YES" }

    /// Whether Safari's own way allowed the extension on the page, so Settings needn't.
    @MainActor private static var allowedInSafari = false

    /// Allows the extension on every site in Settings, in case Safari's own way above didn't.
    @MainActor func test2cAllowEverySite() {
        guard !Self.allowedInSafari else {
            mark("allow: Safari's own way allowed it, Settings is skipped")
            return
        }
        let settings = openExtensionSettings(step: "2c-allow")
        let row = tapAny(["All Websites", "Other Websites", "localhost"], in: settings, wait: 4)
        Thread.sleep(forTimeInterval: 2)
        snap("2c-allow-9-permissions")
        tree("2c-allow-9-permissions", of: settings)
        let allow = tapAny(["Allow"], in: settings, wait: 4)
        Thread.sleep(forTimeInterval: 1.5)
        snap("2c-allow-10-allowed")
        mark("allow: in Settings", ["row": row ?? "not found", "allow": allow ?? "not found"])
        endOthers()
    }

    // MARK: - The navigation with no tap

    @MainActor func test3aNavigations() {
        for (name, items) in [
            ("location-load", ["send": "location", "to": "\(maps)&by=location-load"]),
            ("location-start", ["send": "location", "at": "start", "to": "\(maps)&by=location-start"]),
        ] {
            fromChat("3a-\(name)", page: song(items))
        }
    }

    /// The rest of the extension's ways, and the page's own script doing what the content script does, with nothing of
    /// the extension's: whether it is the extension that opens the app, or any script on a page a chat app opened.
    @MainActor func test3dMoreNavigations() {
        for (name, items) in [
            ("page-script", ["page-sends": "\(maps)&by=page-script"]),
            ("bounce", ["send": "bounce", "to": "\(maps)&by=bounce"]),
        ] {
            fromChat("3d-\(name)", page: song(items), frames: 18)
        }
    }

    @MainActor func test3eTabsAndRules() {
        for (name, items) in [
            ("rule-maps", ["send": "rule-maps"]),
            ("rule-bounce", ["send": "rule-bounce"]),
        ] {
            fromChat("3e-\(name)", page: song(items), frames: 18)
        }
    }

    @MainActor func test3bScheme() {
        fromChat("3b-scheme-1", page: song(["send": "location", "to": "\(scheme)?by=location-1"]), frames: 20)
        fromChat("3b-scheme-2-after-an-open", page: song(["send": "location", "to": "\(scheme)?by=location-2"]), frames: 20)
    }

    /// A typed address and a link tapped on another site, against the link tapped in a chat above.
    @MainActor func test3cOtherWaysToThePage() {
        typed("3c-typed", song(["send": "location", "to": "\(maps)&by=typed"]))
        let page = song(["send": "location", "to": "\(maps)&by=tapped-in-safari"])
        fromChat("3c-tapped-in-safari", page: "http://127.0.0.1:8788/start?to=\(encoded(page))", tap: "The song link", frames: 16)
    }

    // MARK: - Where it runs

    @MainActor func test4SafariSheet() {
        let standIn = XCUIApplication(bundleIdentifier: Self.standInID)
        standIn.terminate()
        standIn.launchEnvironment["STAND_IN_LINK"] = song(["send": "location", "to": "\(maps)&by=sheet"])
        standIn.launch()
        let button = standIn.descendants(matching: .any)["stand-in-sheet"]
        guard button.waitForExistence(timeout: 20) else {
            mark("sheet: no button")
            return
        }
        mark("sheet: opening the page in Safari's sheet")
        window("4-sheet", before: 2, after: 20)
        button.tap()
        burst("4-sheet-1", frames: 30, every: 0.5)
        snap("4-sheet-2-end")
        mark("sheet: the extension's line on the page", ["shown": "\(standIn.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'boppin'")).firstMatch.exists)"])
        tree("4-sheet-2-end", of: standIn)
        mark("sheet: ended", ["front": front()])
        endOthers()
    }

    // MARK: - The Saved music app

    /// The boppin app keeps a Saved music app in the app group and is ended; the extension's native part reads it.
    @MainActor func test5SavedMusicApp() {
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_PROTO"] = "extension"
        app.launchEnvironment["BOPPIN_PROTO_SAVED"] = "\(maps)&by=saved-music-app"
        app.launch()
        _ = app.staticTexts["proto-said"].waitForExistence(timeout: 30)
        Thread.sleep(forTimeInterval: 2)
        snap("5-saved-1-kept")
        mark("saved: the boppin app kept it", ["said": app.staticTexts["proto-said"].label])
        app.terminate()
        mark("saved: the boppin app is ended", ["state": "\(app.state.rawValue)"])
        fromChat("5-saved-2", page: song(["send": "native"]), frames: 18)
        fromChat("5-saved-3-again", page: song(["send": "native"]), frames: 12)
    }

    // MARK: - #406: what the extension leaves for the boppin app

    /// Before the extension is turned on: the boppin app looks in the group.
    @MainActor func test1zNothingLeft() {
        lookInBoppin("1z-nothing-left", state: true)
        endOthers()
    }

    /// Turned on, no page opened yet: whether the background script started by itself and left its note.
    @MainActor func test2azTurnedOn() {
        mark("turned on: the background script's note", ["": hear("left a note", in: "started", within: 20)])
        lookInBoppin("2aa-turned-on", state: true)
        endOthers(keepingSafari: true)
    }

    /// As the setup page would: the boppin app opens the song, Safari shows it, the person goes back to the boppin app,
    /// which has kept running.
    @MainActor func test7aSetup() {
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_PROTO"] = "extension"
        app.launchEnvironment["BOPPIN_PROTO_SONG"] = song(["send": "leave", "name": "setup"])
        app.launch()
        guard app.buttons["Open a song"].waitForExistence(timeout: 30) else {
            mark("setup: no Open a song")
            return
        }
        Thread.sleep(forTimeInterval: 2)
        mark("setup: before", ["found": app.staticTexts["proto-found"].label])
        snap("7a-setup-1-before")
        let tapped = Date()
        app.buttons["Open a song"].tap()
        let left = hear("left a note", in: "setup", within: 45)
        mark("setup: the note", ["": left, "after": String(format: "%.1f s", Date().timeIntervalSince(tapped)), "front": front()])
        Thread.sleep(forTimeInterval: 1)
        snap("7a-setup-2-in-safari")
        // Back as a person goes: the status bar's link to the app they came from, else the app itself.
        let back = XCUIApplication.springboard.descendants(matching: .any).matching(NSPredicate(format: "identifier == 'breadcrumb' OR label CONTAINS[c] 'return to boppin'")).firstMatch
        if back.waitForExistence(timeout: 3) {
            back.tap()
            mark("setup: went back by the status bar")
        } else {
            app.activate()
            mark("setup: no link back found, the boppin app was brought to the front")
        }
        _ = app.wait(for: .runningForeground, timeout: 10)
        Thread.sleep(forTimeInterval: 2)
        snap("7a-setup-3-back")
        mark("setup: back in the running boppin app", ["found": app.staticTexts["proto-found"].label])
        endOthers(keepingSafari: true)
    }

    /// The boppin app not running: started afresh it finds the note; then one left while it wasn't running.
    @MainActor func test7bAfresh() {
        lookInBoppin("7b-afresh-1", state: true)
        endOthers(keepingSafari: true)
        fromChat("7b-afresh-2", page: song(["send": "leave", "name": "not-running"]), frames: 4)
        mark("afresh: the note left while the boppin app wasn't running", ["": hear("left a note", in: "not-running", within: 20)])
        lookInBoppin("7b-afresh-3", state: false)
        endOthers()
    }

    @MainActor private func lookInBoppin(_ step: String, state: Bool) {
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_PROTO"] = "extension"
        app.launch()
        guard app.staticTexts["proto-found"].waitForExistence(timeout: 30) else {
            mark("\(step): the prototype's screen didn't show")
            return
        }
        Thread.sleep(forTimeInterval: 3)
        mark("\(step): looked", ["found": app.staticTexts["proto-found"].label])
        if state {
            // On iOS 26.2 the read had no answer within 3 s once the extension was on (#387).
            app.buttons["State"].tap()
            Thread.sleep(forTimeInterval: 12)
            mark("\(step): the extension's state", ["said": app.staticTexts["proto-said"].label])
        }
        snap(step)
    }

    // MARK: - #405: the cover, and the wait behind it

    /// The page as it is, with no cover: what it looks like arriving, and whole.
    @MainActor func test6aNoCover() {
        covered([Case("no-cover", ["way": "none"], use: true)])
    }

    /// The music app opened after 8 and 9.9 s, the last one with the waiting done by the background script.
    @MainActor func test6bWaits() {
        covered([
            Case("wait-8-strips", ["way": "strips", "wait": "8000"], goes: true),
            Case("wait-9.9-paint", ["way": "paint", "wait": "9900"], goes: true, backToSafari: true),
            Case("wait-9.9-background", ["way": "paint", "wait": "9900", "through": "background"], goes: true),
            Case("wait-9.9-page-replaces-address", ["way": "inset", "wait": "9900", "spa": "1"], goes: true),
        ])
    }

    /// The Bop page's link opened once the 10 s are over.
    @MainActor func test6cAfterTheTen() {
        covered([
            Case("wait-10.5", ["way": "paint", "wait": "10500"], goes: true),
            Case("wait-15", ["way": "paint", "wait": "15000"], goes: true),
            Case("wait-30", ["way": "paint", "wait": "30000"], goes: true),
        ])
    }

    /// The last one has a swipe on the cover, then its ✕, while the page is still arriving.
    @MainActor func test6dTakenAway() {
        covered([
            Case("away-at-3", ["way": "strips", "wait": "3000"], use: true),
            Case("away-at-10", ["way": "paint", "wait": "10000"], use: true),
        ])
        test6gClosed()
    }

    @MainActor func test6gClosed() {
        covered([Case("closed", ["way": "paint", "wait": "20000"], use: true, closes: true)])
    }

    /// A cover exactly as large as the viewport: whether Safari colours its bars by it with no strips.
    @MainActor func test6fFit() {
        covered([Case("wait-9.9-fit", ["way": "fit", "wait": "9900"], goes: true)])
    }

    /// A page with nothing to draw for its first 3 s: when the cover is first seen, without words in it and with.
    @MainActor func test6eEmptyPage() {
        covered([
            Case("empty-3", ["way": "strips", "wait": "5000", "empty": "3000"]),
            Case("empty-3-text", ["way": "strips", "wait": "5000", "empty": "3000", "text": "1"]),
        ])
    }

    /// `goes`: the content script sends the tab on to Maps. `use`: the page is used once the cover is gone.
    private struct Case {
        let name: String
        var items: [String: String]
        let goes, use, closes, backToSafari: Bool

        init(_ name: String, _ items: [String: String], goes: Bool = false, use: Bool = false, closes: Bool = false, backToSafari: Bool = false) {
            self.name = name
            self.items = items
            (self.goes, self.use, self.closes, self.backToSafari) = (goes, use, closes, backToSafari)
            self.items["case"] = name
            self.items["then"] = goes ? "go" : "away"
        }
    }

    /// The stand-in app as a chat with a link for each case. Safari and Maps stay running from one case to the next: Maps
    /// started cold took 14 s to come up on the runner.
    @MainActor private func covered(_ cases: [Case]) {
        let standIn = XCUIApplication(bundleIdentifier: Self.standInID)
        standIn.terminate()
        standIn.launchEnvironment["STAND_IN_LINKS"] = cases.map { one in
            var items = one.items
            items["to"] = "\(maps)&by=\(one.name)"
            return "\(one.name) \(helper)/listen?" + items.sorted { $0.key < $1.key }.map { "\($0.key)=\(encoded($0.value))" }.joined(separator: "&")
        }.joined(separator: "\n")
        standIn.launch()
        for one in cases {
            if standIn.state != .runningForeground {
                standIn.activate()
            }
            let link = standIn.descendants(matching: .any)[one.name]
            guard link.waitForExistence(timeout: 20) else {
                mark("\(one.name): the chat's link didn't show", ["front": front()])
                snap("6-\(one.name)-0-no-link")
                continue
            }
            covered(one, from: link)
        }
        standIn.terminate()
    }

    /// Opens the helper's slow page from the chat with the cover's case in its address, films the screen until it is
    /// over, and takes what follows. While the record turns, the test asks the apps nothing but whether they are in front.
    @MainActor private func covered(_ one: Case, from link: XCUIElement) {
        let name = one.name
        _ = ask("record", ["name": name], timeout: 10)
        mark("\(name): tapping the link in the chat")
        link.tap()
        let up = hear(one.items["way"] == "none" ? "no cover" : "the cover is up", in: name, within: 30)
        mark("\(name): the cover", ["": up])
        guard up == "heard" else {
            snap("6-\(name)-0-no-cover")
            _ = ask("record-stop", [:], timeout: 12)
            return
        }
        Thread.sleep(forTimeInterval: 2)
        snap("6-\(name)-1-at-2s")
        if one.closes {
            let springboard = XCUIApplication.springboard
            let at = { (x: Double, y: Double) in springboard.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: x, dy: y)) }
            at(200, 600).press(forDuration: 0.05, thenDragTo: at(200, 250))
            Thread.sleep(forTimeInterval: 0.5)
            snap("6-\(name)-1b-swiped")
            // Where the first run's pictures have ✕ on an iPhone 17, 402 points wide.
            at(358, 106).tap()
            mark("\(name): tapped where ✕ is", ["": hear("the cover is gone", in: name, within: 4)])
        }
        if one.goes {
            _ = hear("setting the location", in: name, within: 45)
            let sent = Date()
            // Maps' own state never changed while the test slept, so the tab tells when it went behind.
            let behind = hear("the tab is hidden", in: name, within: 20)
            let app = XCUIApplication(bundleIdentifier: "com.apple.Maps")
            mark("\(name): the tab went behind", ["": behind, "after": String(format: "%.1f s", Date().timeIntervalSince(sent))])
            Thread.sleep(forTimeInterval: 2)
            snap("6-\(name)-2-sent")
            _ = ask("record-stop", [:], timeout: 12)
            if app.state != .runningForeground {
                tree("6-\(name)-2-sent", of: XCUIApplication.safari)
                answerQuestions("6-\(name)")
            }
            if one.backToSafari {
                XCUIApplication.safari.activate()
                Thread.sleep(forTimeInterval: 3)
                snap("6-\(name)-3-back-in-safari")
            }
            mark("\(name): ended", ["front": front()])
            return
        }
        if one.items["way"] != "none" {
            _ = hear("the cover is gone", in: name, within: 25)
            Thread.sleep(forTimeInterval: 0.5)
            snap("6-\(name)-2-cover-gone")
        }
        _ = hear("loaded", in: name, within: 20)
        Thread.sleep(forTimeInterval: 2)
        snap("6-\(name)-3-whole")
        _ = ask("record-stop", [:], timeout: 12)
        if one.use {
            let safari = XCUIApplication.safari
            safari.swipeUp()
            Thread.sleep(forTimeInterval: 1.5)
            snap("6-\(name)-4-scrolled")
            safari.swipeDown()
            safari.swipeDown()
            Thread.sleep(forTimeInterval: 1)
            let play = safari.buttons["Play the song"]
            if play.waitForExistence(timeout: 5) {
                play.tap()
                mark("\(name): tapped Play", ["": hear("Play was tapped", in: name, within: 4)])
                Thread.sleep(forTimeInterval: 1.5)
                snap("6-\(name)-5-played")
            } else {
                mark("\(name): no Play button")
            }
            let more = safari.links["More by Vangelis"]
            if more.waitForExistence(timeout: 5) {
                more.tap()
                Thread.sleep(forTimeInterval: 2)
                snap("6-\(name)-6-link-tapped")
            }
        }
        mark("\(name): ended", ["front": front()])
    }

    /// Waits until the content script or the page has told the helper `what` in the case `name`.
    private func hear(_ what: String, in name: String, within seconds: Int) -> String {
        ask("heard", ["case": name, "what": what, "timeout": "\(seconds * 1000)"], timeout: TimeInterval(seconds + 2))
    }

    // MARK: - Steps

    private func song(_ items: [String: String]) -> String {
        "\(helper)/song?" + items.sorted { $0.key < $1.key }.map { "\($0.key)=\(encoded($0.value))" }.joined(separator: "&")
    }

    /// The stand-in app as a chat: shows `page` as a link, which the test taps, then takes what follows. With `tap`,
    /// taps that link on the page Safari opened.
    @MainActor private func fromChat(_ name: String, page: String, tap: String? = nil, frames: Int = 30, keep: Bool = false) {
        let standIn = XCUIApplication(bundleIdentifier: Self.standInID)
        standIn.terminate()
        standIn.launchEnvironment["STAND_IN_LINK"] = page
        standIn.launch()
        let link = standIn.descendants(matching: .any)["stand-in-link"]
        guard link.waitForExistence(timeout: 20) else {
            mark("\(name): the chat's link didn't show")
            snap("\(name)-0-no-link")
            return
        }
        mark("\(name): tapping the link in the chat", ["page": page])
        window(name, before: 2, after: 24)
        link.tap()
        // Safari launched cold took 18 s to load the page on the runner: the frames start once it is in front.
        _ = XCUIApplication.safari.wait(for: .runningForeground, timeout: 20)
        if let tap {
            let safari = XCUIApplication.safari
            dismissSafarisFirstLaunch(safari)
            let onPage = safari.links[tap]
            if onPage.waitForExistence(timeout: 15) {
                snap("\(name)-0-page-with-link")
                mark("\(name): tapping the link on the page", ["link": tap])
                onPage.tap()
            } else {
                mark("\(name): no link on the page", ["link": tap])
                tree("\(name)-0-no-link-on-page", of: safari)
            }
        }
        burst("\(name)-1", frames: frames, every: 0.5)
        answerQuestions(name)
        Thread.sleep(forTimeInterval: 3)
        snap("\(name)-3-end")
        mark("\(name): ended", ["front": front(), "safari": safarisAddress()])
        if !keep {
            endOthers(keepingSafari: true)
        }
    }

    /// Types `address` into Safari's address bar.
    @MainActor private func typed(_ name: String, _ address: String) {
        let safari = XCUIApplication.safari
        safari.terminate()
        safari.launch()
        _ = safari.wait(for: .runningForeground, timeout: 30)
        dismissSafarisFirstLaunch(safari)
        let bar = safari.descendants(matching: .any).matching(NSPredicate(format: "identifier == 'TabBarItemTitle' OR identifier == 'URL' OR label == 'Address' OR label == 'Search or enter website name'")).firstMatch
        guard bar.waitForExistence(timeout: 10) else {
            mark("\(name): no address bar")
            tree("\(name)-0-no-bar", of: safari)
            endOthers()
            return
        }
        bar.tap()
        Thread.sleep(forTimeInterval: 1)
        mark("\(name): typing the address", ["address": address])
        window(name, before: 2, after: 24)
        safari.typeText(address + "\n")
        burst("\(name)-1", frames: 16, every: 0.5)
        answerQuestions(name)
        Thread.sleep(forTimeInterval: 2)
        snap("\(name)-3-end")
        mark("\(name): ended", ["front": front(), "safari": safarisAddress()])
        endOthers()
    }

    /// Opens the extension's page in Settings: by the boppin app's own call where iOS has it, else the long way.
    @MainActor private func openExtensionSettings(step: String) -> XCUIApplication {
        let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
        settings.terminate()
        if Self.quick {
            return openExtensionSettingsTheLongWay(settings, step: step)
        }
        let said = boppinSays("\(step)-1-boppin", tapping: "Open extension settings")
        mark("settings: the boppin app's call", ["said": said])
        if settings.wait(for: .runningForeground, timeout: 10) {
            Thread.sleep(forTimeInterval: 4)
            snap("\(step)-2a-where-the-call-landed-at-4s")
            _ = settings.switches.firstMatch.waitForExistence(timeout: 10)
            snap("\(step)-2-where-the-call-landed")
            tree("\(step)-2-where-the-call-landed", of: settings)
            if settings.switches.firstMatch.waitForExistence(timeout: 3) {
                return settings
            }
            mark("settings: the call landed on no page with a switch")
        }
        return openExtensionSettingsTheLongWay(settings, step: step)
    }

    @MainActor private func openExtensionSettingsTheLongWay(_ settings: XCUIApplication, step: String) -> XCUIApplication {
        settings.terminate()
        settings.launch()
        _ = settings.cells.firstMatch.waitForExistence(timeout: 30)
        Thread.sleep(forTimeInterval: 2)
        for (number, row) in ["Apps", "Safari", "Extensions", "boppin"].enumerated() {
            if row == "Safari" {
                let search = settings.searchFields.firstMatch
                if search.waitForExistence(timeout: 3) {
                    search.tap()
                    search.typeText("Safari")
                    Thread.sleep(forTimeInterval: 1.5)
                }
            }
            let found = settings.descendants(matching: .any).matching(NSPredicate(format: "label ==[c] %@", row)).firstMatch
            for _ in 1...6 where !(found.exists && found.isHittable) {
                settings.swipeUp()
                Thread.sleep(forTimeInterval: 0.8)
            }
            let tapped = tapAny([row], in: settings, wait: 3)
            Thread.sleep(forTimeInterval: 2)
            snap("\(step)-\(number + 3)-\(row)")
            tree("\(step)-\(number + 3)-\(row)", of: settings)
            mark("settings: the long way", ["row": row, "tapped": tapped ?? "not found"])
        }
        return settings
    }

    /// Launches the boppin app's prototype screen, taps `button` and gives back what the screen said.
    @MainActor private func boppinSays(_ step: String, tapping button: String) -> String {
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_PROTO"] = "extension"
        app.launch()
        guard app.buttons[button].waitForExistence(timeout: 30) else {
            snap("\(step)-no-screen")
            return "the prototype's screen didn't show"
        }
        Thread.sleep(forTimeInterval: 2)
        app.buttons[button].tap()
        Thread.sleep(forTimeInterval: 3)
        snap(step)
        let text = app.staticTexts["proto-said"]
        return text.exists ? text.label : "no text (the boppin app isn't in front: \(front()))"
    }

    /// Taps the switch until it reads on, each time another way: in one run of five the first tap left it off.
    @MainActor private func tapSwitch(_ toggle: XCUIElement) {
        let ways: [(String, () -> Void)] = [
            ("its right end", { toggle.coordinate(withNormalizedOffset: CGVector(dx: 0.93, dy: 0.5)).tap() }),
            ("the switch inside it", { toggle.switches.firstMatch.exists ? toggle.switches.firstMatch.tap() : toggle.tap() }),
            ("the element", { toggle.tap() }),
            ("its right end again", { toggle.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5)).tap() }),
        ]
        for (way, tap) in ways {
            tap()
            Thread.sleep(forTimeInterval: 1.5)
            let value = "\(toggle.value ?? "")"
            mark("turn on: tapped the switch", ["way": way, "value": value])
            if value == "1" {
                return
            }
        }
    }

    @MainActor private func dismissSafarisFirstLaunch(_ safari: XCUIApplication) {
        for _ in 1...3 {
            let firstLaunch = [safari.buttons["Continue"], safari.buttons["Not Now"], safari.buttons["xmark.circle.fill"]]
            guard let button = firstLaunch.first(where: { $0.waitForExistence(timeout: 2) }) else { break }
            button.tap()
        }
    }

    /// Takes and answers what Safari or iOS asks: whether to open another app, and the extension's own questions.
    @MainActor private func answerQuestions(_ name: String) {
        let safari = XCUIApplication.safari
        let springboard = XCUIApplication.springboard
        for (who, app) in [("Safari", safari), ("SpringBoard", springboard)] {
            let alert = app.alerts.firstMatch
            guard alert.exists else { continue }
            snap("\(name)-2-asked-by-\(who)")
            tree("\(name)-2-asked-by-\(who)", of: app)
            let texts = alert.staticTexts.allElementsBoundByIndex.map(\.label).joined(separator: " | ")
            let buttons = alert.buttons.allElementsBoundByIndex.map(\.label).joined(separator: " | ")
            mark("\(name): asked", ["by": who, "texts": texts, "buttons": buttons])
            let yes = alert.buttons.matching(NSPredicate(format: "label == 'Open' OR label == 'Continue' OR label BEGINSWITH 'Allow' OR label BEGINSWITH 'Always'")).firstMatch
            if yes.exists {
                yes.tap()
                burst("\(name)-2-after-answer", frames: 8, every: 0.5)
            }
        }
        // Safari's question before it opens another app's scheme is no alert among its elements: found by its button.
        let open = safari.buttons.matching(NSPredicate(format: "label == 'Open'")).firstMatch
        if safari.state == .runningForeground, open.exists {
            snap("\(name)-2-asked-to-open")
            tree("\(name)-2-asked-to-open", of: safari)
            mark("\(name): Safari asked to open another app: answered Open")
            open.tap()
            burst("\(name)-2-after-open", frames: 8, every: 0.5)
        }
    }

    @MainActor private func safarisAddress() -> String {
        let safari = XCUIApplication.safari
        // Asked of Safari behind Maps, the query timed out while Maps drew its globe, and failed the test.
        guard safari.state == .runningForeground else { return "not in front" }
        let bar = safari.descendants(matching: .any).matching(NSPredicate(format: "identifier == 'TabBarItemTitle' OR identifier == 'URL'")).firstMatch
        return bar.exists ? "\(bar.label) \(bar.value ?? "")" : "no address bar found"
    }

    /// Taps the first element whose label or identifier is one of `labels`, and says which.
    @MainActor private func tapAny(_ labels: [String], in app: XCUIApplication, wait: TimeInterval) -> String? {
        for label in labels {
            let found = app.descendants(matching: .any).matching(NSPredicate(format: "label ==[c] %@ OR identifier ==[c] %@", label, label)).firstMatch
            guard found.waitForExistence(timeout: wait) else { continue }
            if found.isHittable {
                found.tap()
            } else {
                found.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
            }
            mark("tapped \(label)")
            return label
        }
        return nil
    }

    /// The apps in front, of those a test may end in.
    @MainActor private func front() -> String {
        let up = Self.apps.filter { XCUIApplication(bundleIdentifier: $0.1).state == .runningForeground }.map(\.0)
        return up.isEmpty ? "none of \(Self.apps.map(\.0).joined(separator: ", "))" : up.joined(separator: " + ")
    }

    /// Ends the apps a test may end in. With `keepingSafari`, Safari stays running in the background, as on a phone
    /// that used it a moment ago: its first launch took the page 15 s to load on the runner.
    @MainActor private func endOthers(keepingSafari: Bool = false) {
        for (name, id) in Self.apps where !(keepingSafari && name == "Safari") {
            let app = XCUIApplication(bundleIdentifier: id)
            if app.state != .notRunning {
                app.terminate()
            }
        }
        XCUIDevice.shared.press(.home)
        Thread.sleep(forTimeInterval: 1)
    }

    @MainActor private func snap(_ name: String) {
        write(XCUIScreen.main.screenshot().pngRepresentation, to: "looked-at/\(name).png")
    }

    @MainActor private func burst(_ name: String, frames: Int, every pause: TimeInterval) {
        for frame in 1...frames {
            snap("\(name)-burst-\(String(format: "%02d", frame))")
            Thread.sleep(forTimeInterval: pause)
        }
    }

    @MainActor private func tree(_ name: String, of app: XCUIApplication) {
        write(Data(app.debugDescription.utf8), to: "trees/\(name).txt")
    }

    private func write(_ data: Data, to path: String) {
        guard let out = ProcessInfo.processInfo.environment["OUT"] else { return }
        let file = URL(fileURLWithPath: out).appendingPathComponent(path)
        try? FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? data.write(to: file)
    }

    private func mark(_ what: String, _ more: [String: String] = [:]) {
        _ = ask("note", more.merging(["who": "test", "what": what]) { given, _ in given })
    }

    /// Names the seconds around now, for the run to cut out of the simulator's log.
    private func window(_ name: String, before: Int = 6, after: Int = 3) {
        _ = ask("window", ["name": name, "before": "\(before)", "after": "\(after)"])
    }

    /// Leaves the unreserved characters as they are: a redirect rule's filter matches the address as written.
    private func encoded(_ text: String) -> String {
        text.addingPercentEncoding(withAllowedCharacters: .alphanumerics.union(CharacterSet(charactersIn: "-._~"))) ?? ""
    }

    /// Asks the helper and waits for its answer, up to `timeout` and a second.
    private func ask(_ path: String, _ items: [String: String], timeout: TimeInterval = 5) -> String {
        let query = items.sorted { $0.key < $1.key }.map { "\(encoded($0.key))=\(encoded($0.value))" }.joined(separator: "&")
        guard let url = URL(string: "\(helper)/\(path)?\(query)") else { return "" }
        let heard = Heard()
        let done = DispatchSemaphore(value: 0)
        var request = URLRequest(url: url)
        request.timeoutInterval = timeout
        URLSession.shared.dataTask(with: request) { data, _, _ in
            heard.set(data.flatMap { String(data: $0, encoding: .utf8) } ?? "")
            done.signal()
        }.resume()
        _ = done.wait(timeout: .now() + timeout + 1)
        return heard.value
    }
}

private final class Heard: @unchecked Sendable {
    private let lock = NSLock()
    private var text = ""

    func set(_ new: String) {
        lock.lock()
        text = new
        lock.unlock()
    }

    var value: String {
        lock.lock()
        defer { lock.unlock() }
        return text
    }
}
