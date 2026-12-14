import UIKit
import XCTest

/// PROTOTYPE for #386, never merged: what a share sheet action, a control, an App Shortcut, a person's own shortcut
/// and a clipboard read do with a music app's song link on a simulator. Nothing here asserts: each step takes the
/// screen (`looked-at/`), a system screen's elements where the next step has to find one (`trees/`), and tells the
/// run's helper (`../tools/prototype-ways-in/helper.mjs`) what it did and which app ended in front, beside what the
/// boppin app, its intents, its action and the stand-in music app tell it themselves (`notes.jsonl`).
final class PrototypeWaysIn: XCTestCase {
    private let helper = "http://localhost:8788"
    private static let standInID = "standin.music"
    private static let apps = [
        ("boppin", "boppin"), ("stand-in", standInID), ("Maps", "com.apple.Maps"), ("Safari", "com.apple.mobilesafari"),
        ("Shortcuts", "com.apple.shortcuts"), ("Settings", "com.apple.Preferences"),
    ]
    /// The stand-in music app's own scheme, an https link an installed app takes, and a web page no app takes.
    private var targets: [(name: String, link: String)] {
        [
            ("scheme", "standin-music://song/blade-runner-blues"),
            ("maps", "https://maps.apple.com/?q=Brandenburg+Gate"),
            ("web", "\(helper)/song?landed=share-action"),
        ]
    }

    override func setUpWithError() throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["PROTOTYPE"] == "YES", "the prototype's own workflow alone runs it")
        continueAfterFailure = true
    }

    // MARK: - Where the system itself sends each link

    @MainActor func test1Baselines() {
        XCUIDevice.shared.press(.home)
        for (name, link) in targets {
            guard let url = URL(string: link.replacingOccurrences(of: "share-action", with: "baseline")) else { continue }
            mark("baseline \(name): the system is asked to open the link", ["link": url.absoluteString])
            XCUIDevice.shared.system.open(url)
            burst("1-baseline-\(name)-1", frames: 5, every: 0.4)
            answerOpenQuestion("1-baseline-\(name)-2-asked")
            Thread.sleep(forTimeInterval: 4)
            snap("1-baseline-\(name)-3-end")
            mark("baseline \(name): ended", ["front": front()])
            endOthers()
        }
    }

    // MARK: - The share sheet action

    @MainActor func test2ShareAction() {
        if let page = URL(string: "\(helper)/song") {
            XCUIApplication.warmUpSafari(on: page)
        }
        for (name, link) in targets {
            guard let page = URL(string: "\(helper)/song?to=\(encoded(link))") else { continue }
            withSafari { safari in
                let action = openSafarisActionList(on: page, in: safari, showing: "Open in boppin")
                snap("2-share-\(name)-1-action-list")
                guard action.exists, action.isHittable else {
                    mark("share \(name): Open in boppin isn't in reach in Safari's action list")
                    tree("2-share-\(name)-1-action-list", of: safari)
                    return
                }
                mark("share \(name): tapping Open in boppin", ["link": link])
                action.tap()
                // The action took 8 s to ask iOS on the runner: frames until well after that.
                burst("2-share-\(name)-2", frames: 26, every: 0.4)
                answerOpenQuestion("2-share-\(name)-3-asked")
                Thread.sleep(forTimeInterval: 4)
                snap("2-share-\(name)-4-end")
                mark("share \(name): ended", ["front": front()])
                safari.activate()
                _ = safari.wait(for: .runningForeground, timeout: 15)
                Thread.sleep(forTimeInterval: 2)
                snap("2-share-\(name)-5-back-in-safari")
                endOthers()
            }
        }
    }

    // MARK: - What was copied

    @MainActor func test3WhatWasCopied() {
        let standIn = XCUIApplication(bundleIdentifier: Self.standInID)
        copy("https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=first", in: standIn)
        snap("3-copied-00-stand-in-copied")

        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_PROTO"] = "clipboard"
        app.launch()
        guard app.buttons["Read"].waitForExistence(timeout: 30) else {
            mark("copied: the prototype's screen didn't show")
            snap("3-copied-01-no-screen")
            return
        }
        snap("3-copied-01-screen")
        app.buttons["Probe"].tap()
        Thread.sleep(forTimeInterval: 1.5)
        snap("3-copied-02-probed")
        mark("copied: probed", ["said": said(app)])

        read(app, step: "03-first-read", answer: "Allow Paste", keepTree: true)
        read(app, step: "04-second-read-of-the-same-copy", answer: "Allow Paste")

        // The system's own paste button, which Apple says asks nothing.
        app.buttons["Paste"].firstMatch.tap()
        Thread.sleep(forTimeInterval: 2)
        snap("3-copied-05-paste-button")
        window("3-copied-05-paste-button")
        mark("copied: the paste button was tapped", ["said": said(app)])

        endOthers()
    }

    /// A no to the question, the read after that no, and the Paste from Other Apps setting.
    @MainActor func test3bANoThenTheSetting() {
        let standIn = XCUIApplication(bundleIdentifier: Self.standInID)
        // A link copied as plain text alone.
        copy("plain https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=second", in: standIn)
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_PROTO"] = "clipboard"
        app.launch()
        guard app.buttons["Read"].waitForExistence(timeout: 30) else {
            mark("copied: the prototype's screen didn't show")
            return
        }
        read(app, step: "06-read-of-a-plain-copy", answer: "Don", keepTree: true)
        read(app, step: "06b-read-again-after-the-no", answer: "Don")

        app.buttons["Settings"].tap()
        let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
        _ = settings.wait(for: .runningForeground, timeout: 30)
        _ = settings.cells.firstMatch.waitForExistence(timeout: 30)
        Thread.sleep(forTimeInterval: 2)
        snap("3-copied-07-settings")
        tree("3-copied-07-settings", of: settings)
        if tapAny(["Paste from Other Apps"], in: settings, wait: 4) == nil {
            // The boppin app's button opened Settings on its first page: the long way, Apps, then boppin.
            mark("copied: no Paste from Other Apps where the boppin app's button opened Settings")
            for (number, row) in ["Apps", "boppin"].enumerated() {
                let found = settings.descendants(matching: .any).matching(NSPredicate(format: "label ==[c] %@", row)).firstMatch
                for _ in 1...5 where !(found.exists && found.isHittable) {
                    settings.swipeUp()
                    Thread.sleep(forTimeInterval: 1)
                }
                let tapped = tapAny([row], in: settings, wait: 3)
                Thread.sleep(forTimeInterval: 2.5)
                snap("3-copied-07-settings-\(number + 1)-\(row)")
                tree("3-copied-07-settings-\(number + 1)-\(row)", of: settings)
                mark("copied: in Settings", ["row": row, "tapped": tapped ?? "not found"])
            }
            guard tapAny(["Paste from Other Apps"], in: settings, wait: 4) != nil else {
                mark("copied: no Paste from Other Apps in the boppin app's settings")
                endOthers()
                return
            }
        }
        Thread.sleep(forTimeInterval: 2)
        snap("3-copied-08-paste-from-other-apps")
        tree("3-copied-08-paste-from-other-apps", of: settings)
        for (number, choice) in [(9, "Allow"), (11, "Deny"), (13, "Ask")] {
            let picked = tapAny([choice], in: settings, wait: 4)
            Thread.sleep(forTimeInterval: 1.5)
            snap("3-copied-\(String(format: "%02d", number))-setting-\(choice.lowercased())")
            mark("copied: the setting is set", ["choice": choice, "tapped": picked ?? "not found"])
            app.activate()
            _ = app.wait(for: .runningForeground, timeout: 15)
            Thread.sleep(forTimeInterval: 1.5)
            read(app, step: "\(String(format: "%02d", number + 1))-read-with-\(choice.lowercased())", answer: "Allow Paste")
            settings.activate()
            _ = settings.wait(for: .runningForeground, timeout: 15)
            Thread.sleep(forTimeInterval: 1.5)
        }
        endOthers()
    }

    /// Taps Read, takes what iOS asks, answers with the button whose label starts with `answer`, and tells what the
    /// boppin app got. The question is looked for outside the boppin app first: the read holds the app's main thread.
    @MainActor private func read(_ app: XCUIApplication, step: String, answer: String, keepTree: Bool = false) {
        let springboard = XCUIApplication.springboard
        app.buttons["Read"].tap()
        Thread.sleep(forTimeInterval: 3.5)
        snap("3-copied-\(step)-1-after-read")
        window("3-copied-\(step)")
        let wanted = NSPredicate(format: "label BEGINSWITH %@", answer)
        var where_ = "no question found"
        let outside = springboard.buttons.matching(wanted).firstMatch
        if outside.waitForExistence(timeout: 2) {
            where_ = "asked, in SpringBoard's elements"
            if keepTree { tree("3-copied-\(step)-question", of: springboard) }
            outside.tap()
        } else {
            let inside = app.buttons.matching(wanted).firstMatch
            if inside.waitForExistence(timeout: 2) {
                where_ = "asked, in the boppin app's elements"
                if keepTree { tree("3-copied-\(step)-question", of: app) }
                inside.tap()
            } else if keepTree {
                tree("3-copied-\(step)-no-question", of: springboard)
            }
        }
        Thread.sleep(forTimeInterval: 1.5)
        snap("3-copied-\(step)-2-end")
        mark("copied: \(step)", ["question": where_, "answered with": answer, "said": said(app)])
    }

    @MainActor private func said(_ app: XCUIApplication) -> String {
        let text = app.staticTexts["proto-said"]
        return text.waitForExistence(timeout: 5) ? text.label : "the boppin app's text wasn't found"
    }

    // MARK: - A control

    /// The three controls stay in Control Center for the tests after this one, which a run names with it.
    @MainActor func test4aAddControls() {
        let app = XCUIApplication()
        app.launch()
        Thread.sleep(forTimeInterval: 6)
        XCUIDevice.shared.press(.home)
        Thread.sleep(forTimeInterval: 2)
        let springboard = XCUIApplication.springboard
        var added: [String] = []
        for (index, control) in ["Proto open", "Proto forward", "Proto background"].enumerated() {
            if addControl(control, step: "4-control-add-\(index + 1)", in: springboard) {
                added.append(control)
            } else if index == 0 {
                break
            }
        }
        mark("control: added", ["controls": added.joined(separator: ", ")])
    }

    @MainActor func test4bOpenControl() {
        press("Proto open", mode: "standin", step: "4b-1")
        press("Proto open", mode: "maps", step: "4b-2")
        press("Proto open", mode: "web", step: "4b-3")
    }

    @MainActor func test4cForwardControl() {
        press("Proto forward", mode: "standin", step: "4c-1")
        press("Proto forward", mode: "confirm standin", step: "4c-2")
        press("Proto forward", mode: "stay", step: "4c-3")
    }

    @MainActor func test4dForwardControlReadsWhatWasCopied() {
        copy("https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=control", in: XCUIApplication(bundleIdentifier: Self.standInID))
        press("Proto forward", mode: "read standin", step: "4d-1")
    }

    @MainActor func test4eBackgroundControl() {
        copy("https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=background", in: XCUIApplication(bundleIdentifier: Self.standInID))
        press("Proto background", mode: "standin", step: "4e-1")
    }

    /// Presses one control in Control Center with the helper's mode set, and takes what follows.
    @MainActor private func press(_ control: String, mode: String, step number: String) {
        let springboard = XCUIApplication.springboard
        let step = "\(number)-\(control.replacingOccurrences(of: " ", with: "-"))-\(mode.replacingOccurrences(of: " ", with: "-"))"
        endOthers(keeping: "boppin")
        XCUIDevice.shared.press(.home)
        Thread.sleep(forTimeInterval: 1)
        setMode(mode)
        openControlCenter(springboard)
        let button = springboard.buttons[control]
        guard button.waitForExistence(timeout: 5) else {
            mark("control: \(control) isn't in Control Center")
            snap("\(step)-0-not-found")
            tree("\(step)-0-not-found", of: springboard)
            XCUIDevice.shared.press(.home)
            return
        }
        snap("\(step)-0-before")
        mark("control: pressing \(control)", ["mode": mode, "the boppin app before": "\(XCUIApplication().state.rawValue) (1 not running, 3 in the background, 4 in front)"])
        button.tap()
        burst("\(step)-1", frames: 10, every: 0.1)
        Thread.sleep(forTimeInterval: 2)
        snap("\(step)-2-after-2s")
        window(step, before: 5, after: 6)
        tree(step, of: springboard)
        let asked = springboard.alerts.firstMatch.exists
        for label in ["Allow Paste", "Continue", "Open"] {
            let yes = springboard.buttons[label]
            if yes.exists {
                mark("control: answered a question", ["button": label])
                yes.tap()
                Thread.sleep(forTimeInterval: 2.5)
                snap("\(step)-3-after-\(label.replacingOccurrences(of: " ", with: "-"))")
            }
        }
        Thread.sleep(forTimeInterval: mode.contains("web") ? 12 : 3)
        snap("\(step)-4-end")
        mark("control: ended \(control)", ["mode": mode, "front": front(), "an alert stood after the press": "\(asked)"])
        answerAlerts("\(step)-5-alert")
        XCUIDevice.shared.press(.home)
        Thread.sleep(forTimeInterval: 1)
    }

    /// Swipes down from the top right corner, as on an iPhone with no Home button.
    @MainActor private func openControlCenter(_ springboard: XCUIApplication) {
        // On iOS 26.5 the Home Screen's Maps widget asked for the location, and its alert kept Control Center shut.
        answerAlerts("alert-before-control-center")
        let from = springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.0))
        let to = springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.6))
        from.press(forDuration: 0.1, thenDragTo: to)
        Thread.sleep(forTimeInterval: 1.5)
    }

    /// Adds one of the boppin app's controls from Control Center's gallery. The gallery's elements aren't known
    /// from here: each step takes the screen and the elements, for the next run to find what this one missed.
    @MainActor private func addControl(_ control: String, step: String, in springboard: XCUIApplication) -> Bool {
        openControlCenter(springboard)
        _ = tapAny(["Add Controls"], in: springboard, wait: 4)
        Thread.sleep(forTimeInterval: 1)
        _ = tapAny(["Add a Control"], in: springboard, wait: 4)
        Thread.sleep(forTimeInterval: 1.5)
        let search = springboard.searchFields.firstMatch
        if search.waitForExistence(timeout: 4) {
            search.tap()
            search.typeText("Proto")
            Thread.sleep(forTimeInterval: 2)
            snap("\(step)-1-gallery")
        }
        let found = tapAny([control], in: springboard, wait: 4) != nil
        Thread.sleep(forTimeInterval: 2)
        snap("\(step)-2-picked")
        XCUIDevice.shared.press(.home)
        Thread.sleep(forTimeInterval: 1)
        XCUIDevice.shared.press(.home)
        Thread.sleep(forTimeInterval: 1)
        return found
    }

    // MARK: - App Shortcuts and a person's own shortcut

    /// One App Shortcut a test, each with the boppin app left running behind: tapping a second tile stops the first.
    @MainActor func test5aAppShortcutComesForward() {
        runAppShortcut("Proto come forward", mode: "standin", step: "5a")
    }

    @MainActor func test5bAppShortcutInTheBackground() {
        copy("https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=app-shortcut", in: XCUIApplication(bundleIdentifier: Self.standInID))
        runAppShortcut("Proto in the background", mode: "standin", step: "5b")
    }

    @MainActor func test5cAppShortcutOpensALink() {
        // The stand-in music app's own scheme: with Maps' https link this App Shortcut brought Maps forward.
        runAppShortcut("Proto open link", mode: "standin", step: "5c")
    }

    /// Opens the Shortcuts app on the boppin app's App Shortcuts, as a first launch shows them.
    @MainActor private func openAppShortcuts(step: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launch()
        Thread.sleep(forTimeInterval: 5)
        XCUIDevice.shared.press(.home)
        let shortcuts = XCUIApplication(bundleIdentifier: "com.apple.shortcuts")
        shortcuts.launch()
        mark("shortcuts: launched", ["in front": "\(shortcuts.wait(for: .runningForeground, timeout: 90))"])
        Thread.sleep(forTimeInterval: 4)
        for _ in 1...3 {
            guard tapAny(["Continue", "Not Now"], in: shortcuts, wait: 1.5) != nil else { break }
            Thread.sleep(forTimeInterval: 2)
        }
        // The boppin app's App Shortcuts are listed by app, one level up from All Shortcuts.
        let back = shortcuts.buttons["BackButton"]
        if back.waitForExistence(timeout: 3) {
            back.tap()
            Thread.sleep(forTimeInterval: 2)
        }
        // The Shortcuts app's first launch listed no app at all: the second did.
        if tapAny(["boppin"], in: shortcuts, wait: 12) == nil {
            mark("shortcuts: no boppin among the App Shortcuts, launching the Shortcuts app again")
            shortcuts.terminate()
            shortcuts.launch()
            _ = shortcuts.wait(for: .runningForeground, timeout: 60)
            Thread.sleep(forTimeInterval: 4)
            if back.waitForExistence(timeout: 3) {
                back.tap()
                Thread.sleep(forTimeInterval: 2)
            }
            if tapAny(["boppin"], in: shortcuts, wait: 12) == nil {
                mark("shortcuts: no boppin among the App Shortcuts")
                tree("\(step)-no-boppin", of: shortcuts)
            }
        }
        Thread.sleep(forTimeInterval: 2)
        snap("\(step)-0-boppins-app-shortcuts")
        return shortcuts
    }

    @MainActor private func runAppShortcut(_ name: String, mode: String, step number: String) {
        let step = "\(number)-\(name.replacingOccurrences(of: " ", with: "-"))-\(mode)"
        let shortcuts = openAppShortcuts(step: step)
        setMode(mode)
        let tile = shortcuts.descendants(matching: .any).matching(NSPredicate(format: "label ==[c] %@", name)).firstMatch
        guard tile.waitForExistence(timeout: 5) else {
            mark("shortcuts: no \(name) to run")
            tree("\(step)-not-found", of: shortcuts)
            return
        }
        mark("shortcuts: running the App Shortcut \(name)", ["mode": mode, "the boppin app before": "\(XCUIApplication().state.rawValue) (1 not running, 3 in the background, 4 in front)"])
        tile.tap()
        burst("\(step)-1", frames: 24, every: 0.5)
        window(step, before: 22, after: 6)
        let alert = shortcuts.alerts.firstMatch
        // Only with the Shortcuts app still in front: asked behind another app, it held the test for four minutes.
        if shortcuts.state == .runningForeground, alert.exists {
            mark("shortcuts: the Shortcuts app said", ["alert": alert.label, "buttons": alert.buttons.allElementsBoundByIndex.map(\.label).joined(separator: " | ")])
            tree("\(step)-alert", of: shortcuts)
        }
        answerOpenQuestion("\(step)-2-asked")
        Thread.sleep(forTimeInterval: 5)
        snap("\(step)-3-end")
        mark("shortcuts: ended \(name)", ["mode": mode, "front": front()])
        answerAlerts("\(step)-4-alert")
        endOthers()
    }

    /// A person's own shortcut: Get Clipboard, the boppin app's intent, Open URLs.
    @MainActor func test5dOwnShortcut() {
        let app = XCUIApplication()
        app.launch()
        Thread.sleep(forTimeInterval: 4)
        endOthers()
        let shortcuts = XCUIApplication(bundleIdentifier: "com.apple.shortcuts")
        shortcuts.launch()
        _ = shortcuts.wait(for: .runningForeground, timeout: 90)
        Thread.sleep(forTimeInterval: 3)
        for _ in 1...3 {
            guard tapAny(["Continue", "Not Now"], in: shortcuts, wait: 1.5) != nil else { break }
            Thread.sleep(forTimeInterval: 2)
        }
        let create = tapAny(["main.button.newshortcut", "New Shortcut"], in: shortcuts, wait: 5)
        mark("shortcuts: creating one", ["tapped": create ?? "nothing found"])
        Thread.sleep(forTimeInterval: 3)
        // iOS 27 opens a new shortcut on "describe a shortcut"; Editor in its bar is the list of actions.
        let editor = tapAny(["Editor"], in: shortcuts, wait: 3)
        mark("shortcuts: switching to the editor", ["tapped": editor ?? "no Editor button"])
        Thread.sleep(forTimeInterval: 3)
        snap("5d-01-editor")

        // The list of actions stood empty under its search field: what a category holds, and whether waiting fills it.
        for (number, category) in ["Scripting", "Controls"].enumerated() where tapAny([category], in: shortcuts, wait: 3) != nil {
            Thread.sleep(forTimeInterval: 6)
            snap("5d-02-category-\(number + 1)-\(category)")
            tree("5d-02-category-\(number + 1)-\(category)", of: shortcuts)
            _ = tapAny(["Back", "BackButton", "Close", "Cancel"], in: shortcuts, wait: 2)
            Thread.sleep(forTimeInterval: 1.5)
        }
        for (number, action) in ["Get Clipboard", "Proto find in my music app", "Open URLs"].enumerated() {
            let step = "5d-1\(number + 1)-\(action.replacingOccurrences(of: " ", with: "-"))"
            let field = shortcuts.searchFields.firstMatch
            guard field.waitForExistence(timeout: 5), field.isHittable else {
                mark("shortcuts: no field in reach to search actions in", ["action": action])
                snap("\(step)-no-field")
                tree("\(step)-no-field", of: shortcuts)
                break
            }
            field.tap()
            Thread.sleep(forTimeInterval: 1)
            _ = tapAny(["Continue"], in: shortcuts, wait: 1.5)
            let clear = shortcuts.buttons["Clear text"]
            if clear.exists { clear.tap() }
            field.typeText(action)
            // A row of the list, not the field that now holds the same words.
            let named = NSPredicate(format: "label ==[c] %@", action)
            var found = shortcuts.cells.matching(named).firstMatch
            var listed = false
            for _ in 1...7 where !listed {
                for row in [shortcuts.cells.matching(named).firstMatch, shortcuts.buttons.matching(named).firstMatch, shortcuts.staticTexts.matching(named).firstMatch] where !listed && row.exists {
                    found = row
                    listed = true
                }
                if !listed { Thread.sleep(forTimeInterval: 2.5) }
            }
            snap("\(step)-1-searched")
            tree("\(step)-1-searched", of: shortcuts)
            if number == 0 { window(step, before: 20, after: 2) }
            if listed {
                found.tap()
                Thread.sleep(forTimeInterval: 3)
                snap("\(step)-2-added")
                tree("\(step)-2-added", of: shortcuts)
            }
            mark("shortcuts: searched an action", ["action": action, "listed within 20 s": "\(listed)"])
        }
        let done = tapAny(["Done"], in: shortcuts, wait: 3)
        Thread.sleep(forTimeInterval: 3)
        snap("5d-20-after-done")
        tree("5d-20-after-done", of: shortcuts)
        mark("shortcuts: left the editor", ["tapped": done ?? "no Done"])
        endOthers()
    }

    // MARK: - What every test does

    /// Has the stand-in music app copy `link`, so iOS's paste question names another app.
    @MainActor private func copy(_ link: String, in standIn: XCUIApplication) {
        standIn.terminate()
        standIn.launchEnvironment["STAND_IN_COPIES"] = link
        standIn.launch()
        let copied = standIn.staticTexts["stand-in-copied"].waitForExistence(timeout: 30)
        mark("the stand-in music app copied a link", ["shown": "\(copied)", "link": link])
    }

    /// Where iOS asks whether to open another app, takes the question and says yes.
    @MainActor private func answerOpenQuestion(_ name: String) {
        let open = XCUIApplication.springboard.buttons["Open"]
        guard open.waitForExistence(timeout: 2) else { return }
        snap(name)
        mark("iOS asked whether to open the app: answered Open")
        open.tap()
    }

    /// Where a system alert stands over the screen, such as an app's first question, takes it and answers no.
    @MainActor private func answerAlerts(_ name: String) {
        let springboard = XCUIApplication.springboard
        for _ in 1...3 {
            let alert = springboard.alerts.firstMatch
            guard alert.exists else { return }
            snap(name)
            let texts = alert.staticTexts.allElementsBoundByIndex.map(\.label).joined(separator: " | ")
            let buttons = alert.buttons.allElementsBoundByIndex.map(\.label).joined(separator: " | ")
            mark("a system alert stood over the screen", ["texts": texts, "buttons": buttons])
            let no = alert.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Don' OR label == 'Cancel' OR label == 'Not Now' OR label == 'OK'")).firstMatch
            guard no.exists else { return }
            no.tap()
            Thread.sleep(forTimeInterval: 1.5)
        }
    }

    /// Taps the first element whose label or identifier is one of `labels`, and says which.
    @MainActor private func tapAny(_ labels: [String], in app: XCUIApplication, wait: TimeInterval) -> String? {
        for label in labels {
            let found = app.descendants(matching: .any).matching(NSPredicate(format: "label ==[c] %@ OR identifier ==[c] %@", label, label)).firstMatch
            guard found.waitForExistence(timeout: wait) else { continue }
            let frame = found.frame
            if found.isHittable {
                found.tap()
            } else {
                found.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
            }
            mark("tapped \(label)", ["frame": "\(Int(frame.minX)),\(Int(frame.minY)) \(Int(frame.width))x\(Int(frame.height))"])
            return label
        }
        return nil
    }

    /// The apps in front, of those a test may end in.
    @MainActor private func front() -> String {
        let up = Self.apps.filter { XCUIApplication(bundleIdentifier: $0.1).state == .runningForeground }.map(\.0)
        return up.isEmpty ? "none of \(Self.apps.map(\.0).joined(separator: ", "))" : up.joined(separator: " + ")
    }

    @MainActor private func endOthers(keeping kept: String = "") {
        for (name, id) in Self.apps where name != kept {
            let app = XCUIApplication(bundleIdentifier: id)
            if app.state != .notRunning {
                app.terminate()
            }
        }
        if kept.isEmpty {
            XCUIDevice.shared.press(.home)
            Thread.sleep(forTimeInterval: 1)
        }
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

    private func setMode(_ mode: String) {
        _ = ask("mode", ["set": mode])
    }

    private func encoded(_ text: String) -> String {
        text.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""
    }

    /// Asks the helper and waits for its answer, up to 6 s.
    private func ask(_ path: String, _ items: [String: String]) -> String {
        let query = items.sorted { $0.key < $1.key }.map { "\(encoded($0.key))=\(encoded($0.value))" }.joined(separator: "&")
        guard let url = URL(string: "\(helper)/\(path)?\(query)") else { return "" }
        let heard = Heard()
        let done = DispatchSemaphore(value: 0)
        var request = URLRequest(url: url)
        request.timeoutInterval = 5
        URLSession.shared.dataTask(with: request) { data, _, _ in
            heard.set(data.flatMap { String(data: $0, encoding: .utf8) } ?? "")
            done.signal()
        }.resume()
        _ = done.wait(timeout: .now() + 6)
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
