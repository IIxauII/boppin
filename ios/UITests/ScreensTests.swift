import UIKit
import XCTest

/// The boppin app's screens, for the iOS Screens workflow to compare with the
/// references `references.txt` names. A screen added to the app gets a `capture` here.
///
/// The workflow runs every test light, dark, and once more light at the largest text size, which is for the
/// Paste box, the Bop page and the Share entry only: a test of any other screen, or of a system screen, starts with
/// `try XCTSkipIf(largestText, "<screen> is left out of the largest text size pass")`.
final class ScreensTests: XCTestCase {
    /// How long a pasted link waits for its answer: the first request from a simulator just booted
    /// has taken over 10 s on GitHub's runners.
    private let answered: TimeInterval = 30

    /// Not for merging: fails the first time it runs on a simulator and passes the second, to show the workflows'
    /// second run of a failed test.
    @MainActor func testFailsOnceThenPasses() {
        let marker = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("failed-once")
        guard FileManager.default.fileExists(atPath: marker.path) else {
            FileManager.default.createFile(atPath: marker.path, contents: nil)
            return XCTFail("the first run, meant to fail")
        }
    }

    /// Not for merging: fails both times, to show the warning for the test above in a job that fails.
    @MainActor func testFailsTwice() {
        XCTFail("meant to fail")
    }

    @MainActor func testThePasteBoxEmpty() {
        let app = XCUIApplication()
        app.launch()
        let wordmark = app.descendants(matching: .any).matching(NSPredicate(format: "label == 'boppin'")).firstMatch
        XCTAssertTrue(wordmark.waitForExistence(timeout: 10), "no wordmark on the launch screen")
        capture("paste-box", of: app)
    }

    @MainActor func testARefusalUnderThePasteBox() {
        let app = paste("paste/v1/bops/not-a-source-music-app")
        let refusal = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Tidal links'")).firstMatch
        XCTAssertTrue(refusal.waitForExistence(timeout: answered), "no refusal under the Paste box")
        capture("paste-box-refusal", of: app)
    }

    @MainActor func testTheMakersBopPage() {
        let app = paste("bop/v1/bops/new-song")
        XCTAssertTrue(app.staticTexts["Never Gonna Give You Up"].waitForExistence(timeout: answered), "no Bop page")
        XCTAssertTrue(app.buttons["Copy link"].exists, "no Copy on the Bop page")
        waitForTheCover(in: app)
        capture("bop-page-maker", of: app)
    }

    /// Typed words get Suggestions; dragging them puts the keyboard away, the last one can still be scrolled to,
    /// and picking it lands on the Maker's Bop page. The words name the stand-in's saved answer for
    /// `POST /api/v1/suggestions`; a bare host and path is words to the boppin app.
    @MainActor func testThePasteBoxWithSuggestions() {
        let app = XCUIApplication()
        app.launch()
        let box = app.textFields.firstMatch
        XCTAssertTrue(box.waitForExistence(timeout: 10), "no Paste box")
        box.tap()
        box.typeText("stand-in.test/paste/v1/suggestions/words")
        let first = app.buttons.matching(NSPredicate(format: "label CONTAINS 'The Weeknd'")).firstMatch
        XCTAssertTrue(first.waitForExistence(timeout: answered), "no Suggestions under the Paste box")
        capture("paste-box-suggestions", of: app)

        // Dragged by a row in view: `app.scrollViews` also finds the keyboard's, and the first of them is one.
        let rows = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Blinding Lights'"))
        let dragTheSuggestions: @MainActor () -> Void = {
            rows.allElementsBoundByIndex.first { $0.isHittable }?.swipeUp()
        }
        dragTheSuggestions()
        XCTAssertTrue(app.keyboards.firstMatch.waitForNonExistence(timeout: 5), "dragging the Suggestions left the keyboard up")
        let last = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Loi'")).firstMatch
        for _ in 1...5 where !last.isHittable {
            dragTheSuggestions()
        }
        XCTAssertTrue(last.isHittable, "with the keyboard away, the last Suggestion can't be scrolled to")
        last.tap()
        XCTAssertTrue(app.buttons["Copy link"].waitForExistence(timeout: answered), "picking a Suggestion didn't land on the Bop page")
    }

    /// The Share entry from end to end, as a person uses it, and never retried: share a page from Safari, tap boppin,
    /// and the Second share sheet opens by itself with the short link. Safari shares the stand-in's own address,
    /// which names no saved answer, so the stand-in answers with its first bop's (`../tools/stand-in/`).
    @MainActor func testSharingFromSafariOpensTheSecondShareSheetWithTheShortLink() throws {
        try XCTSkipIf(largestText, "Safari's share sheets are left out of the largest text size pass")
        let standIn = try XCTUnwrap(ProcessInfo.processInfo.environment["STAND_IN"], "the workflow passes TEST_RUNNER_STAND_IN")
        // Installed and opened once, so the share sheet lists its Share entry.
        let app = XCUIApplication()
        app.launch()
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        // Launched from Safari, the next test's app would show a back link to it in the status bar, as it did when this
        // test failed halfway.
        defer {
            app.terminate()
            safari.terminate()
            XCUIDevice.shared.press(.home)
        }
        safari.launch()
        safari.open(try XCTUnwrap(URL(string: "\(standIn)/api/v1/music-apps")))
        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 30), "Safari didn't open the page")
        // Safari's first launch on a simulator covers the page with sheets of what's new, and on iOS 26 with a tip
        // over the toolbar whose dismiss region takes the next tap; a later launch shows neither.
        for _ in 1...4 {
            let firstLaunch = [safari.buttons["Continue"], safari.buttons["Not Now"], safari.buttons["xmark.circle.fill"]]
            guard let button = firstLaunch.first(where: { $0.waitForExistence(timeout: 3) }) else { break }
            button.tap()
        }

        let share = safari.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'share' OR identifier CONTAINS[c] 'share'")).firstMatch
        // Safari keeps Share behind More where the toolbar is short of room.
        let more = safari.buttons["MoreMenuButton"]
        for _ in 1...2 where !share.waitForExistence(timeout: 10) && more.exists {
            more.tap()
        }
        XCTAssertTrue(share.waitForExistence(timeout: 10), "no Share in Safari")
        share.tap()

        let boppin = NSPredicate(format: "label == 'boppin'")
        let entry = safari.descendants(matching: .any).matching(boppin).firstMatch
        let listed = entry.waitForExistence(timeout: 15)
        lookAt("share-first-sheet")
        XCTAssertTrue(listed, "boppin isn't in Safari's share sheet")
        // A new Share entry goes at the end of the row of apps, off a small screen.
        let row = safari.collectionViews.containing(boppin).firstMatch
        for _ in 1...4 where !entry.isHittable && row.exists {
            row.swipeLeft()
        }
        entry.tap()

        // Only the Second share sheet shows boppin.de: the first shows the stand-in's address.
        let shortLink = safari.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'boppin.de'")).firstMatch
        XCTAssertTrue(shortLink.waitForExistence(timeout: answered), "no Second share sheet with the short link")
        lookAt("share-second-sheet")
    }

    /// The Share entry waiting past 2 s, then giving up at 15 s with Try again: the stand-in holds its answer 20 s.
    @MainActor func testTheShareEntryTakingAWhileThenGivingUp() {
        let app = shareEntry("bop/v1/bops/answers-after-20-s")
        // It shows from 2 s to 15 s after the share; a launch on a slow simulator can take most of that.
        XCTAssertTrue(app.staticTexts["Your music app is taking a while."].waitForExistence(timeout: answered), "no taking a while")
        XCTAssertTrue(app.staticTexts["bopping"].exists, "no bopping beside it")
        XCTAssertTrue(app.buttons["Close"].exists, "no Close while waiting")
        capture("share-entry-waiting", of: app)

        let notAnswering = app.staticTexts["A music service isn't answering right now. Try again in a minute."]
        XCTAssertTrue(notAnswering.waitForExistence(timeout: 20), "didn't give up at 15 s")
        let tryAgain = app.buttons["Try again"]
        XCTAssertTrue(tryAgain.exists, "no Try again where trying again can help")
        XCTAssertTrue(app.buttons["Close"].exists, "no Close beside Try again")
        capture("share-entry-not-answering", of: app)

        tryAgain.tap()
        XCTAssertTrue(app.staticTexts["bopping"].waitForExistence(timeout: 5), "Try again didn't bop again")
    }

    /// A refused share: its own text without "Paste a … song link", and Close alone.
    @MainActor func testARefusalInTheShareEntry() {
        let app = shareEntry("paste/v1/bops/not-a-source-music-app")
        let refusal = app.staticTexts["Tidal links can't be converted yet."]
        // The first request from a simulator just booted can take longer than the Share entry waits, which then gives
        // up with Try again: a person would tap it.
        let tryAgain = app.buttons["Try again"]
        for _ in 1...2 where !refusal.waitForExistence(timeout: answered) && tryAgain.exists {
            tryAgain.tap()
        }
        XCTAssertTrue(refusal.waitForExistence(timeout: answered), "no refusal, or one with its hint")
        XCTAssertTrue(app.buttons["Close"].exists, "no Close")
        XCTAssertFalse(app.buttons["Try again"].exists, "Try again where trying again can't help")
        capture("share-entry-refusal", of: app)
    }

    /// The boppin app showing the Share entry's screens for a share of a link that names the stand-in's answer
    /// (`App/ShareEntryForScreens.swift`), with no share sheet.
    @MainActor private func shareEntry(_ answer: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-ShareEntry", "https://stand-in.test/\(answer)"]
        app.launch()
        return app
    }

    /// The hand-written answer's Napster, which no boppin app has a mark for, shows in its place before the cut.
    @MainActor func testAnUnknownMusicAppAndMoreAppsOpen() {
        let app = paste("bop/v1/bops/unknown-music-app")
        XCTAssertTrue(link("Open in Napster", in: app).waitForExistence(timeout: answered), "no row for the unknown music app")
        waitForTheCover(in: app)
        capture("bop-page-unknown-music-app", of: app)
        let more = app.buttons["More apps"]
        XCTAssertTrue(more.exists, "no More apps")
        XCTAssertFalse(link("Open in Deezer", in: app).exists, "Deezer shows before More apps is opened")
        more.tap()
        XCTAssertTrue(link("Open in Deezer", in: app).waitForExistence(timeout: 5), "More apps didn't open")
        let footer = link("Privacy and terms", in: app)
        XCTAssertTrue(footer.waitForExistence(timeout: 5), "no footer under the music apps")
        // To the very end, so the screen is the same however far a swipe carries: one swipe past the footer.
        for _ in 1...10 where !footer.isHittable {
            app.swipeUp()
        }
        app.swipeUp()
        capture("bop-page-more-apps", of: app)
    }

    /// Settings from the Paste screen's gear: the Saved music app set there moves to the front of the Bop page's
    /// music apps, and Ask each time clears it. A Screens run starts each launch with none saved (`BoppinApp`), so
    /// the second Bop page is pasted in the same launch.
    @MainActor func testSettingsSetsAndClearsTheSavedMusicApp() throws {
        try XCTSkipIf(largestText, "Settings is left out of the largest text size pass")
        let app = paste("bop/v1/bops/new-song")
        XCTAssertTrue(app.staticTexts["Never Gonna Give You Up"].waitForExistence(timeout: answered), "no Bop page")
        let deezerRow = link("Open in Deezer", in: app)
        let spotifyRow = link("Open in Spotify", in: app)
        XCTAssertTrue(deezerRow.waitForExistence(timeout: 5), "no Deezer on the Bop page")
        XCTAssertGreaterThan(deezerRow.frame.minY, spotifyRow.frame.minY, "Deezer is before Spotify with none saved")

        goBack(in: app)
        openSettings(in: app)
        let openLinksIn = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Open links in'")).firstMatch
        XCTAssertTrue(openLinksIn.waitForExistence(timeout: 10), "no Open links in in Settings")
        XCTAssertTrue(openLinksIn.label.contains("Ask each time"), "a Saved music app before one was set: \(openLinksIn.label)")
        XCTAssertTrue(link("Privacy and terms", in: app).exists, "no Privacy and terms in Settings")
        XCTAssertTrue(link("Source code", in: app).exists, "no Source code in Settings")
        capture("settings", of: app)

        openLinksIn.tap()
        let deezer = app.buttons["Deezer"]
        XCTAssertTrue(deezer.waitForExistence(timeout: answered), "the music apps weren't listed")
        capture("settings-open-links-in", of: app)
        deezer.tap()
        XCTAssertTrue(label(of: openLinksIn, contains: "Deezer"), "Settings doesn't say Deezer: \(openLinksIn.label)")

        goBack(in: app)
        pasteLink("bop/v1/bops/new-song", in: app)
        XCTAssertTrue(app.staticTexts["Never Gonna Give You Up"].waitForExistence(timeout: answered), "no Bop page")
        XCTAssertTrue(deezerRow.waitForExistence(timeout: 5), "no Deezer on the Bop page")
        XCTAssertLessThan(deezerRow.frame.minY, spotifyRow.frame.minY, "the Saved music app isn't first on the Bop page")

        goBack(in: app)
        openSettings(in: app)
        XCTAssertTrue(openLinksIn.waitForExistence(timeout: 10), "no Open links in in Settings")
        openLinksIn.tap()
        let askEachTime = app.buttons["Ask each time"]
        XCTAssertTrue(askEachTime.waitForExistence(timeout: 5), "no Ask each time")
        askEachTime.tap()
        XCTAssertTrue(label(of: openLinksIn, contains: "Ask each time"), "Settings still has a Saved music app: \(openLinksIn.label)")
    }

    /// A new person's first open: how to share, then where boppin links open, left with Not now. Every other launch
    /// in a Screens run starts past the slides (`BoppinApp`).
    @MainActor func testTheFirstOpenSlides() throws {
        try XCTSkipIf(largestText, "The first-open slides are left out of the largest text size pass")
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_FIRST_OPEN"] = "YES"
        app.launch()
        XCTAssertTrue(app.staticTexts["How to share"].waitForExistence(timeout: 10), "no slide 1 on first open")
        capture("first-open-how-to-share", of: app)
        app.buttons["Next"].tap()
        XCTAssertTrue(app.staticTexts["Where should boppin links open?"].waitForExistence(timeout: 5), "no slide 2")
        XCTAssertTrue(app.buttons["Deezer"].waitForExistence(timeout: answered), "the music apps weren't listed")
        capture("first-open-where-links-open", of: app)
        app.buttons["Not now"].tap()
        XCTAssertTrue(app.staticTexts["Where should boppin links open?"].waitForNonExistence(timeout: 5), "Not now didn't close the slides")
        XCTAssertTrue(app.textFields.firstMatch.isHittable, "no Paste box after Not now")
    }

    /// Coming back from the first music app opened asks "next time?"; coming back from the next one doesn't, after
    /// Not now. The music app's link opens in Safari, the simulator having no music app.
    @MainActor func testNextTimeIsAskedOnceOnComingBackFromAMusicApp() throws {
        try XCTSkipIf(largestText, "\"next time?\" is left out of the largest text size pass")
        let app = paste("bop/v1/bops/new-song")
        XCTAssertTrue(app.staticTexts["Never Gonna Give You Up"].waitForExistence(timeout: answered), "no Bop page")
        waitForTheCover(in: app)
        let deezer = link("Open in Deezer", in: app)
        XCTAssertTrue(deezer.waitForExistence(timeout: 5), "no Deezer on the Bop page")
        for _ in 1...10 where !deezer.isHittable {
            app.swipeUp()
        }
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        // Brought back from Safari, the next test's launch now and then still showed a back link to it in the status bar.
        defer {
            app.terminate()
            safari.terminate()
            XCUIDevice.shared.press(.home)
        }

        let question = app.staticTexts["Go straight to Deezer next time?"]
        deezer.tap()
        // The link opens in Safari, which is waited for: on the runner boppin's own state didn't read as gone within 10 s,
        // though it had gone.
        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 30), "the music app's link didn't open Safari")
        app.activate()
        XCTAssertTrue(question.waitForExistence(timeout: 10), "no \"next time?\" naming Deezer on coming back")
        // To the very end, as for More apps: over the cover, the status bar's colour, fading back from Safari's, changed
        // from run to run.
        let footer = link("Privacy and terms", in: app)
        for _ in 1...10 where !footer.isHittable {
            app.swipeUp()
        }
        app.swipeUp()
        capture("next-time", of: app)
        app.buttons["Not now"].tap()
        XCTAssertTrue(question.waitForNonExistence(timeout: 5), "Not now didn't close \"next time?\"")

        deezer.tap()
        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 30), "the music app's link didn't open Safari")
        app.activate()
        XCTAssertFalse(question.waitForExistence(timeout: 5), "\"next time?\" was asked twice")
    }

    /// A Receiver with no Saved music app opens a bop's short link and lands on its Bop page in the boppin app. The
    /// stand-in answers the read with the saved known bop (`../libs/bop/answers/saved/v1/bops/read/`).
    @MainActor func testTheReceiversBopPageThroughAClaimedLink() throws {
        let app = XCUIApplication()
        app.launch()
        openClaimedLink(try XCTUnwrap(URL(string: "https://boppin.de/s/Ab3dE9xZ")), in: app)
        XCTAssertTrue(app.staticTexts["Never Gonna Give You Up"].waitForExistence(timeout: answered), "no Bop page for the Claimed link")
        XCTAssertTrue(app.buttons["Copy link"].exists, "no Copy on the Receiver's Bop page")
        waitForTheCover(in: app)
        capture("bop-page-receiver", of: app)
    }

    /// With Deezer saved, a Claimed link shows the record and "Opening in Deezer" while the bop is read, which the
    /// stand-in holds 15 s (`../libs/bop/answers/by-hand/v1/bops/read/held.json`); then Deezer's real link is
    /// Auto-opened, in Safari as the simulator has no Deezer, and the Bop page stays in boppin.
    @MainActor func testOpeningAClaimedLinkAutoOpensTheSavedMusicApp() throws {
        try XCTSkipIf(largestText, "Opening a Claimed link is left out of the largest text size pass")
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_KEEPS_SAVED_MUSIC_APP"] = "YES"
        app.launch()
        saveDeezer(in: app)
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        // Brought back from Safari, the next test's launch now and then still showed a back link to it in the status bar.
        defer {
            app.terminate()
            safari.terminate()
            XCUIDevice.shared.press(.home)
        }

        openClaimedLink(try XCTUnwrap(URL(string: "https://boppin.de/s/HeldRead")), in: app)
        XCTAssertTrue(app.staticTexts["Opening in Deezer"].waitForExistence(timeout: 10), "no \"Opening in Deezer\" while the bop is read")
        capture("claimed-link-opening", of: app)

        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: answered), "Deezer's real link wasn't Auto-opened")
        app.activate()
        XCTAssertTrue(app.staticTexts["Never Gonna Give You Up"].waitForExistence(timeout: 10), "the Bop page didn't stay in boppin after Auto-open")
    }

    /// No answer at all: the stand-in closes the connection (`../libs/bop/answers/by-hand/v1/bops/read/no-answer.json`).
    @MainActor func testAClaimedLinkWithNoConnection() throws {
        try XCTSkipIf(largestText, "A Claimed link's refusals are left out of the largest text size pass")
        let app = XCUIApplication()
        app.launch()
        openClaimedLink(try XCTUnwrap(URL(string: "https://boppin.de/s/NoAnswer")), in: app)
        let said = app.staticTexts["No connection. Check that you're online, then try again."]
        XCTAssertTrue(said.waitForExistence(timeout: answered), "no \"No connection\" for a read with no answer")
        let tryAgain = app.buttons["Try again"]
        XCTAssertTrue(tryAgain.exists, "no Try again with no connection")
        capture("claimed-link-no-connection", of: app)
    }

    @MainActor func testAClaimedLinkToAMissingBop() throws {
        try XCTSkipIf(largestText, "A Claimed link's refusals are left out of the largest text size pass")
        let app = XCUIApplication()
        app.launch()
        openClaimedLink(try XCTUnwrap(URL(string: "https://boppin.de/s/AAAAAAAA")), in: app)
        XCTAssertTrue(app.staticTexts["That boppin link doesn't exist any more."].waitForExistence(timeout: answered), "no message for a missing bop")
        XCTAssertFalse(app.buttons["Try again"].exists, "Try again for a bop that doesn't exist")
        capture("claimed-link-missing-bop", of: app)
    }

    @MainActor private func saveDeezer(in app: XCUIApplication) {
        openSettings(in: app)
        let openLinksIn = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Open links in'")).firstMatch
        XCTAssertTrue(openLinksIn.waitForExistence(timeout: 10), "no Open links in in Settings")
        openLinksIn.tap()
        let deezer = app.buttons["Deezer"]
        XCTAssertTrue(deezer.waitForExistence(timeout: answered), "the music apps weren't listed")
        deezer.tap()
        XCTAssertTrue(label(of: openLinksIn, contains: "Deezer"), "Settings doesn't say Deezer: \(openLinksIn.label)")
        goBack(in: app)
    }

    /// How to share in the Bop page's footer and in Settings opens slide 1 alone, closed with Done.
    @MainActor func testHowToShareOpensSlide1() throws {
        try XCTSkipIf(largestText, "How to share is left out of the largest text size pass")
        let app = paste("bop/v1/bops/new-song")
        XCTAssertTrue(app.staticTexts["Never Gonna Give You Up"].waitForExistence(timeout: answered), "no Bop page")
        let howToShare = app.buttons["How to share"]
        XCTAssertTrue(howToShare.waitForExistence(timeout: 5), "no How to share in the Bop page's footer")
        for _ in 1...10 where !howToShare.isHittable {
            app.swipeUp()
        }
        howToShare.tap()
        closeSlide1(in: app)

        goBack(in: app)
        openSettings(in: app)
        let inSettings = app.buttons["How to share"]
        XCTAssertTrue(inSettings.waitForExistence(timeout: 10), "no How to share in Settings")
        inSettings.tap()
        closeSlide1(in: app)
    }

    @MainActor private func closeSlide1(in app: XCUIApplication) {
        let done = app.buttons["Done"]
        XCTAssertTrue(done.waitForExistence(timeout: 5), "How to share didn't open slide 1")
        XCTAssertTrue(app.staticTexts["Keep boppin at the front"].exists, "slide 1 without Favorites")
        XCTAssertFalse(app.buttons["Next"].exists, "slide 1 opened alone leads on to slide 2")
        done.tap()
        XCTAssertTrue(done.waitForNonExistence(timeout: 5), "Done didn't close slide 1")
    }

    @MainActor private func openSettings(in app: XCUIApplication) {
        let settings = app.buttons["Settings"]
        XCTAssertTrue(settings.waitForExistence(timeout: 5), "no Settings gear on the Paste screen")
        settings.tap()
    }

    @MainActor private func goBack(in app: XCUIApplication) {
        app.navigationBars.buttons.element(boundBy: 0).tap()
    }

    @MainActor private func label(of element: XCUIElement, contains text: String) -> Bool {
        let said = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label CONTAINS %@", text), object: element)
        return XCTWaiter().wait(for: [said], timeout: 5) == .completed
    }

    /// A SwiftUI `Link`, by its label: iOS 27 reads it as a link but iOS 26 doesn't, so `app.links` misses it in the
    /// iOS Oldest OS run.
    @MainActor private func link(_ label: String, in app: XCUIApplication) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
    }

    /// The cover comes from the music app's server, as in the app: a screen taken before it lands would differ.
    @MainActor private func waitForTheCover(in app: XCUIApplication) {
        let cover = app.descendants(matching: .any).matching(identifier: "cover-loaded").firstMatch
        XCTAssertTrue(cover.waitForExistence(timeout: answered), "the cover didn't load")
    }

    /// Pastes into the Paste box a link that names the stand-in's saved answer for `POST /api/v1/bops`
    /// (`../tools/stand-in/`), with the edit menu's Paste, as a person does.
    @MainActor private func paste(_ answer: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launch()
        pasteLink(answer, in: app)
        return app
    }

    @MainActor private func pasteLink(_ answer: String, in app: XCUIApplication) {
        let link = "https://stand-in.test/\(answer)"
        let box = app.textFields.firstMatch
        XCTAssertTrue(box.waitForExistence(timeout: 10), "no Paste box")
        UIPasteboard.general.string = link
        box.tap()
        let pasteItem = app.menuItems["Paste"]
        // Typed in place of a paste, the link would arrive in pieces and bop the first piece. On a
        // simulator just booted, a tap can land too late after the one before it to open the menu,
        // so the tap is tried again.
        for _ in 1...3 where !pasteItem.exists {
            box.tap()
            _ = pasteItem.waitForExistence(timeout: 5)
        }
        XCTAssertTrue(pasteItem.exists, "no edit menu with Paste on the Paste box")
        pasteItem.tap()
    }

    /// Proves the run's plumbing: a screen that reads the API reads the saved answers from here.
    func testTheStandInServesTheSavedAnswers() async throws {
        let standIn = try XCTUnwrap(ProcessInfo.processInfo.environment["STAND_IN"], "the workflow passes TEST_RUNNER_STAND_IN")
        let (data, response) = try await URLSession.shared.data(from: XCTUnwrap(URL(string: "\(standIn)/api/v1/music-apps")))
        XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, 200)
        let answer = try JSONSerialization.jsonObject(with: data) as? [String: Any]
        XCTAssertNotNil(answer?["musicApps"] as? [Any], "not the saved music apps answer")
    }

    /// The pass at the largest text size, which the workflow names in `TEXT_SIZE`.
    private var largestText: Bool {
        ProcessInfo.processInfo.environment["TEXT_SIZE"] == "largest"
    }

    /// Takes the screen for the workflow to compare, then audits it when the run asks for it in `AUDIT`: iOS
    /// Screens does, on the newest iOS; iOS Oldest OS doesn't.
    @MainActor private func capture(_ screen: String, of app: XCUIApplication) {
        let name = take(screen, into: "SCREENS_DIR")
        if ProcessInfo.processInfo.environment["AUDIT"] == "YES" {
            audit(app, screen: name, largestText: largestText)
        }
    }

    /// Takes a screen that isn't boppin's own, such as the system's share sheet, to be looked at, never compared
    /// nor audited.
    @MainActor private func lookAt(_ screen: String) {
        take(screen, into: "LOOKED_AT_DIR")
    }

    /// Takes the screen, named `ios-<screen>-<theme>.png` as the screenshots branch names an app's
    /// pictures, `ios-<screen>-largest-text-<theme>.png` in the largest text size pass. The workflow names the
    /// theme in `THEME`. Written to the folder the run names in `folder`, and attached to the test either way.
    @MainActor @discardableResult private func take(_ screen: String, into folder: String) -> String {
        let environment = ProcessInfo.processInfo.environment
        let shot = XCUIScreen.main.screenshot()
        let name = "ios-\(screen)\(largestText ? "-largest-text" : "")-\(environment["THEME"] ?? "light")"
        let attachment = XCTAttachment(screenshot: shot)
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
        if let path = environment[folder] {
            let file = URL(fileURLWithPath: path).appendingPathComponent("\(name).png")
            XCTAssertNoThrow(try shot.pngRepresentation.write(to: file), "couldn't write \(file.path)")
        }
        return name
    }
}
