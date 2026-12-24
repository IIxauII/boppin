import UIKit
import XCTest

/// A test that leaves the boppin app for Safari is also named in the iOS Screens workflow's `LEAVE_FOR_SAFARI`, or
/// every PR runs it.
final class ScreensTests: XCTestCase {
    private let answered: TimeInterval = 30
    @MainActor private static var safariIsWarm = false

    /// Not in `setUp`: a job whose tests stay in the boppin app would wait a minute or more for an unused Safari.
    @MainActor private func warmUpSafariOnce() {
        guard !ScreensTests.safariIsWarm, let standIn = ProcessInfo.processInfo.environment["STAND_IN"],
            let page = URL(string: "\(standIn)/api/v1/music-apps")
        else { return }
        ScreensTests.safariIsWarm = true
        XCUIApplication.warmUpSafari(on: page)
    }

    @MainActor func testThePasteBoxEmpty() {
        let app = XCUIApplication()
        app.launch()
        let wordmark = app.descendants(matching: .any).matching(NSPredicate(format: "label == 'boppin'")).firstMatch
        XCTAssertTrue(wordmark.appears(within: 10), "no wordmark on the launch screen")
        XCTAssertFalse(app.keyboards.firstMatch.exists, "a keyboard before the Paste box was tapped")
        let box = app.textFields.firstMatch
        XCTAssertGreaterThan(box.frame.minY, app.frame.height * 0.75, "the Paste box doesn't rest at the bottom")
        XCTAssertLessThan(wordmark.frame.maxY, box.frame.minY, "the wordmark isn't above the Paste box")
        capture("paste-box", of: app)
    }

    @MainActor func testARefusalAboveThePasteBox() {
        let app = paste("paste/v1/bops/not-a-source-music-app")
        let refusal = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Tidal links'")).firstMatch
        XCTAssertTrue(waitForAnswer(refusal, in: app, timeout: answered), "no refusal above the Paste box")
        let box = app.textFields.firstMatch
        XCTAssertLessThan(refusal.frame.maxY, box.frame.minY, "the refusal isn't above the Paste box")
        XCTAssertFalse(app.buttons["Try again"].exists, "Try again where trying again can't help")
        XCTAssertTrue(box.isEnabled, "the box isn't back in full ink after the refusal")
        XCTAssertTrue(
            (box.value as? String)?.hasSuffix("not-a-source-music-app") ?? false, "the box doesn't hold the paste")
        XCTAssertFalse(app.keyboards.firstMatch.exists, "a keyboard came with the refusal")
        capture("paste-box-refusal", of: app)
    }

    @MainActor func testAPastesWaitAndItsGiveUpAt10s() {
        let app = paste("bop/v1/bops/answers-after-20-s")
        // Taken before the app is asked anything: on the runner one question has held it for 20 s, past the give-up.
        capture("paste-box-waiting", of: app)
        let box = app.textFields.firstMatch

        let notAnswering = app.staticTexts.matching(
            NSPredicate(format: "label BEGINSWITH %@", "A music service isn't answering right now.")
        ).firstMatch
        XCTAssertTrue(notAnswering.appears(within: 15), "didn't give up at 10 s")
        let tryAgain = app.buttons["Try again"]
        XCTAssertTrue(tryAgain.exists, "no Try again where trying again can help")
        XCTAssertGreaterThan(tryAgain.frame.minY, notAnswering.frame.minY, "Try again isn't under the reason")
        XCTAssertLessThan(tryAgain.frame.maxY, box.frame.minY, "the note isn't above the Paste box")
        XCTAssertTrue(box.isEnabled, "the box isn't back in full ink after the give-up")
        XCTAssertFalse(app.keyboards.firstMatch.exists, "a keyboard came with the give-up")
        capture("paste-box-not-answering", of: app)
        if picturesOnly { return }

        tryAgain.tap()
        XCTAssertTrue(notAnswering.waitForNonExistence(timeout: 5), "Try again didn't take the note away")
    }

    @MainActor func testAPickedSuggestionsWaitShowsItsCoverOnTheRecord() {
        let app = XCUIApplication()
        app.launch()
        let box = app.textFields.firstMatch
        XCTAssertTrue(box.waitForExistence(timeout: 10), "no Paste box")
        box.tap()
        box.typeText("stand-in.test/paste/v1/suggestions/held-pick")
        let song = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Rick Astley'")).firstMatch
        XCTAssertTrue(song.waitForExistence(timeout: answered), "no Suggestion to pick")
        song.tap()
        capture("paste-box-waiting-pick", of: app)
        if picturesOnly { return }
        XCTAssertFalse(app.keyboards.firstMatch.exists, "the keyboard stayed up through the pick's wait")
    }

    @MainActor func testTheMakersBopPage() {
        let app = paste("bop/v1/bops/new-song")
        XCTAssertTrue(
            waitForAnswer(app.staticTexts["Never Gonna Give You Up"], in: app, timeout: answered), "no Bop page")
        XCTAssertTrue(app.buttons["Copy link"].exists, "no Copy on the Bop page")
        capture("bop-page-maker", of: app)
    }

    @MainActor func testTheBopPagesShareSheetNamesTheSong() throws {
        try XCTSkipIf(largestText, "The system's share sheet is left out of the largest text size pass")
        let app = paste("bop/v1/bops/new-song")
        let share = app.buttons["Share"]
        XCTAssertTrue(share.appears(within: answered), "no Share on the Bop page")
        share.tap()
        let header = shareSheetHeader(naming: "Never Gonna Give You Up – Rick Astley", in: app)
        XCTAssertTrue(header.appears(within: 10), "the share sheet's header doesn't name the song")
        lookAt("bop-page-share-sheet")
    }

    @MainActor func testThePasteBoxWithSuggestions() {
        let app = XCUIApplication()
        app.launch()
        let box = app.textFields.firstMatch
        XCTAssertTrue(box.appears(within: 10), "no Paste box")
        box.tap()
        box.typeText("stand-in.test/paste/v1/suggestions/words")
        let best = app.buttons.matching(NSPredicate(format: "label CONTAINS 'The Weeknd'")).firstMatch
        XCTAssertTrue(best.appears(within: answered), "no Suggestions above the Paste box")
        let keyboard = app.keyboards.firstMatch
        XCTAssertTrue(keyboard.exists, "no keyboard while typing")
        XCTAssertLessThanOrEqual(box.frame.maxY, keyboard.frame.minY, "the keyboard covers the Paste box")
        XCTAssertLessThan(best.frame.maxY, box.frame.minY, "the best match isn't above the Paste box")
        let second = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Emily Dawn'")).firstMatch
        XCTAssertLessThan(second.frame.maxY, best.frame.minY + 1, "the best match isn't the one next to the Paste box")
        capture("paste-box-suggestions", of: app)
        if picturesOnly { return }

        // Dragged by a row in view, as the first of `app.scrollViews` is the keyboard's.
        let rows = app.buttons.matching(
            NSPredicate(format: "label CONTAINS 'The Weeknd' OR label CONTAINS 'Emily Dawn' OR label CONTAINS 'Tebey'"))
        rows.allElementsBoundByIndex.first { $0.isHittable }?.swipeDown()
        XCTAssertTrue(keyboard.waitForNonExistence(timeout: 5), "dragging the Suggestions left the keyboard up")
        let last = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Loi'")).firstMatch
        for _ in 1...5 where !last.isHittable {
            rows.allElementsBoundByIndex.first { $0.isHittable }?.swipeDown()
        }
        XCTAssertTrue(last.isHittable, "the farthest Suggestion can't be scrolled to")
        last.tap()
        XCTAssertTrue(
            waitForAnswer(app.buttons["Copy link"], in: app, timeout: answered),
            "picking a Suggestion didn't land on the Bop page")
    }

    @MainActor func testSharingFromSafariOpensTheSecondShareSheetWithTheShortLink() throws {
        try XCTSkipIf(largestText, "Safari's share sheets are left out of the largest text size pass")
        warmUpSafariOnce()
        let page = try standIn("api/v1/music-apps")
        withSafari { safari in
            let entry = openSafarisShareSheet(on: page, in: safari)
            lookAt("share-first-sheet")
            XCTAssertTrue(entry.exists, "boppin isn't in Safari's share sheet")
            tapTheShareEntry(entry, in: safari)
            // The stand-in answers at once, so the card may already have made way.
            lookAt("share-card")
            expectTheSecondShareSheet(naming: "Never Gonna Give You Up – Rick Astley", within: answered, in: safari)
            lookAt("share-second-sheet")
        }
    }

    @MainActor func testSharingFromSafariThroughShareBoppinLinkOpensTheSecondShareSheet() throws {
        try XCTSkipIf(largestText, "Safari's share sheets are left out of the largest text size pass")
        warmUpSafariOnce()
        let page = try standIn("api/v1/music-apps")
        withSafari { safari in
            let action = openSafarisActionList(on: page, in: safari, showing: "Share boppin link")
            lookAt("share-link-action-list")
            XCTAssertTrue(action.exists, "Share boppin link isn't in Safari's action list")
            XCTAssertTrue(action.isHittable, "Share boppin link wasn't scrolled to in Safari's action list")
            tapTheAction(action, in: safari)
            lookAt("share-link-card")
            expectTheSecondShareSheet(naming: "Never Gonna Give You Up – Rick Astley", within: answered, in: safari)
            lookAt("share-link-second-sheet")
        }
    }

    @MainActor func testSharingFromSafariThroughOpenInBoppinLandsOnTheBopPage() throws {
        try XCTSkipIf(largestText, "Safari's share sheets are left out of the largest text size pass")
        warmUpSafariOnce()
        let page = try standIn("api/v1/music-apps")
        withSafari { safari in
            let action = openSafarisActionList(on: page, in: safari, showing: "Open in boppin")
            lookAt("open-in-boppin-action-list")
            XCTAssertTrue(action.exists, "Open in boppin isn't in Safari's action list")
            XCTAssertTrue(action.isHittable, "Open in boppin wasn't scrolled to in Safari's action list")
            let app = XCUIApplication()
            tapTheOpeningAction(action, opening: app)
            XCTAssertTrue(
                app.wait(for: .runningForeground, timeout: 15),
                "Open in boppin didn't bring the boppin app to the front")
            XCTAssertTrue(
                app.staticTexts["Never Gonna Give You Up"].appears(within: answered), "no Bop page in the boppin app")
            XCTAssertTrue(app.buttons["Copy link"].exists, "not the Maker's Bop page")
            lookAt("open-in-boppin-bop-page")
            safari.activate()
            XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 15), "Safari didn't come back")
            XCTAssertFalse(
                safari.descendants(matching: .any).matching(NSPredicate(format: "label == 'Open in boppin'")).firstMatch
                    .exists,
                "Safari's share sheet is still open")
            lookAt("open-in-boppin-back-in-safari")
        }
    }

    @MainActor func testSharingFromSafariThroughOpenInMyMusicAppOpensTheSavedMusicApp() throws {
        try XCTSkipIf(largestText, "Safari's share sheets are left out of the largest text size pass")
        warmUpSafariOnce()
        let page = try standIn("music-app-link?to=https://stand-in.test/bop/v1/bops/answers-after-3-s")
        withSafari { safari in
            saveDeezer(in: XCUIApplication())
            let action = openSafarisActionList(on: page, in: safari, showing: "Open in my music app")
            lookAt("open-in-my-music-app-action-list")
            XCTAssertTrue(action.exists, "Open in my music app isn't in Safari's action list")
            XCTAssertTrue(action.isHittable, "Open in my music app wasn't scrolled to in Safari's action list")
            tapTheAction(action, in: safari)
            lookAt("open-in-my-music-app-card")
            // On a simulator Deezer's link opens in Safari, at the stand-in, whose page names the address it was asked.
            let deezer = safari.descendants(matching: .any).matching(
                NSPredicate(format: "label CONTAINS 'www.deezer.com/track/14408104'")
            ).firstMatch
            XCTAssertTrue(deezer.waitForExistence(timeout: answered), "Deezer's link wasn't opened")
            XCTAssertFalse(waitingShareCard(in: safari).exists, "the Share card stands over the music app")
            XCTAssertFalse(action.exists, "Safari's share sheet is still open")
            lookAt("open-in-my-music-app-opened")
        }
    }

    @MainActor func testSharingFromSafariThroughOpenInMyMusicAppWithNoSavedMusicAppOpensWhereOneIsPicked() throws {
        try XCTSkipIf(largestText, "Safari's share sheets are left out of the largest text size pass")
        warmUpSafariOnce()
        let page = try standIn("music-app-link?to=https://stand-in.test/bop/v1/bops/new-song")
        withSafari { safari in
            let action = openSafarisActionList(on: page, in: safari, showing: "Open in my music app")
            XCTAssertTrue(action.isHittable, "Open in my music app wasn't scrolled to in Safari's action list")
            let app = XCUIApplication()
            tapTheOpeningAction(action, opening: app)
            XCTAssertTrue(
                app.wait(for: .runningForeground, timeout: 15),
                "Open in my music app didn't bring the boppin app to the front")
            XCTAssertTrue(app.buttons["Deezer"].appears(within: answered), "no music app to pick")
            XCTAssertTrue(app.buttons["Ask each time"].exists, "not Open links in")
            lookAt("open-in-my-music-app-pick")
        }
    }

    @MainActor func testASongLinkFromAnotherAppIsCaughtInSafariAndOpensTheSavedMusicApp() throws {
        executionTimeAllowance = catchingsTimeAllowance
        warmUpSafariOnce()
        try withSafari { safari in
            saveDeezer(in: XCUIApplication())
            turnCatchingOn(in: safari)
            letTheNativePartStart(on: try standIn(noSongPage))
            openInSafariFromAChat(try standIn("song-page?to=https://stand-in.test/bop/v1/bops/new-song"))
            let cover = waitUntilTheSongPageShows(.theCover, within: 60)
            if let cover { keep(cover, as: "catching-cover", in: "LOOKED_AT_DIR") }
            XCTAssertNotNil(cover, "boppin's record didn't cover the song's page")
            // Of the apps on a simulator, Maps stands for the Saved music app: it takes its https links from Safari.
            let maps = XCUIApplication(bundleIdentifier: "com.apple.Maps")
            defer { maps.terminate() }
            XCTAssertTrue(maps.wait(for: .runningForeground, timeout: 60), "the bop's link didn't open its app")
            lookAt("catching-opened")

            safari.activate()
            expectTheSongPageWholeAndUsable(in: safari)
            let covered = whenItWasCovered(in: safari)
            XCTAssertTrue(covered.waitForExistence(timeout: 5), "the song's page doesn't say when it was covered")
            XCTAssertTrue(covered.label.hasPrefix("Covered before"), covered.label)
            lookAt("catching-back-in-safari")
        }
    }

    @MainActor func testACaughtLinkThatGivesNoSongLeavesItsPageInSafari() throws {
        executionTimeAllowance = catchingsTimeAllowance
        warmUpSafariOnce()
        try withSafari { safari in
            saveDeezer(in: XCUIApplication())
            turnCatchingOn(in: safari)
            openInSafariFromAChat(try standIn("song-page?to=https://stand-in.test/bop/v1/bops/answers-after-20-s"))
            XCTAssertNotNil(
                waitUntilTheSongPageShows(.theCover, within: 60), "boppin's record didn't cover the song's page")
            expectTheSongPageWholeAndUsable(in: safari)
            lookAt("catching-stepped-aside")
        }
    }

    @MainActor func testTheRowFollowsAllowExtensionInSettings() {
        executionTimeAllowance = catchingsTimeAllowance
        warmUpSafariOnce()
        withSafari { safari in
            saveDeezer(in: XCUIApplication())
            turnCatchingOn(in: safari)
            let app = appThatAsksSafari()
            openSettings(in: app)
            expectTheRow(in: app, toSay: ListingLanguage.english.on)
            switchTheExtensionInSettings(on: false)
            app.activate()
            expectTheRow(in: app, toSay: ListingLanguage.english.off)
            lookAt("catching-extension-off")
            switchTheExtensionInSettings(on: true)
            app.activate()
            expectTheRow(in: app, toSay: ListingLanguage.english.on)
        }
    }

    @MainActor func testSwitchedOffInTheBoppinAppNoSongLinkIsCaughtUntilItIsOnAgain() throws {
        executionTimeAllowance = catchingsTimeAllowance
        warmUpSafariOnce()
        try withSafari { safari in
            saveDeezer(in: XCUIApplication())
            turnCatchingOn(in: safari)
            switchCatching(on: false)
            defer { switchCatching(on: true) }
            // The extension hears of the switch with the first page it hands over.
            letTheNativePartStart(on: try standIn(noSongPage))
            let song = try standIn("song-page?to=https://stand-in.test/bop/v1/bops/answers-after-20-s")
            openInSafariFromAChat(song)
            XCTAssertNotNil(waitUntilTheSongPageShows(.thePage, within: 30), "no song's page in Safari")
            XCTAssertFalse(
                whenItWasCovered(in: safari).waitForExistence(timeout: 12),
                "boppin's record covered a page all the same")
            lookAt("catching-switched-off")

            switchCatching(on: true)
            openInSafariFromAChat(song)
            XCTAssertNotNil(
                waitUntilTheSongPageShows(.theCover, within: 60), "switched on again, no record covered the song's page"
            )
        }
    }

    /// The stand-in's page writes it, also for a cover that came and went at once.
    @MainActor private func whenItWasCovered(in safari: XCUIApplication) -> XCUIElement {
        safari.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Covered'")).firstMatch
    }

    @MainActor private func switchCatching(on: Bool) {
        let app = appThatAsksSafari()
        openSettings(in: app)
        openTheSetupPage(in: app)
        app.switches.firstMatch.turn(on: on)
        goBack(in: app)
        expectTheRow(in: app, toSay: on ? ListingLanguage.english.on : ListingLanguage.english.off)
        app.terminate()
    }

    @MainActor private func openTheSetupPage(in app: XCUIApplication, language: ListingLanguage = .english) {
        tap(linksFromOtherMusicAppsRow(in: app, language: language), until: app.switches.firstMatch)
        Thread.sleep(forTimeInterval: 1)
    }

    /// The first of Catching's tests also turns the extension on, in Settings and in Safari.
    private let catchingsTimeAllowance: TimeInterval = 480

    @MainActor private static var catchingIsOn = false

    /// The way the setup page leads a person, with a music app saved.
    @MainActor private func turnCatchingOn(in safari: XCUIApplication) {
        guard !Self.catchingIsOn else { return }
        let app = appThatAsksSafari()
        openSettings(in: app)
        expectTheRow(in: app, toSay: ListingLanguage.english.off)
        openTheSetupPage(in: app)
        app.buttons["Open Settings"].tap()
        XCTAssertTrue(
            XCUIApplication.iOSSettings.wait(for: .runningForeground, timeout: 30), "Open Settings didn't open Settings"
        )
        lookAt("catching-setup-open-settings")
        switchTheExtensionInSettings(on: true)

        app.activate()
        expectStep("1. \(ListingLanguage.english.allowInSettings)", isDone: true, in: app)
        expectStep("2. \(ListingLanguage.english.allowInSafari)", isDone: false, in: app)
        lookAt("catching-setup-one-step-left")
        app.buttons["Open a song"].tap()
        XCTAssertTrue(safari.hasLaunched(within: 90), "Open a song didn't open Safari")
        dismissSafarisFirstLaunch(in: safari)
        XCTAssertNotNil(waitUntilTheSongPageShows(.thePage, within: 30), "no song's page in Safari")
        allowTheExtensionOnEveryWebsite(in: safari)
        Self.catchingIsOn = true
        Thread.sleep(forTimeInterval: nativePartsFirstStart)

        app.activate()
        expectStep("2. \(ListingLanguage.english.allowInSafari)", isDone: true, in: app)
        lookAt("catching-setup-on")
        goBack(in: app)
        expectTheRow(in: app, toSay: ListingLanguage.english.on)
        safari.terminate()
    }

    /// A Screens build else leaves Safari unasked, so that no test sees what another turned on.
    @MainActor private func appThatAsksSafari() -> XCUIApplication {
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_SAFARI_EXTENSION"] = "asked"
        app.launchEnvironment["BOPPIN_KEEPS_SAVED_MUSIC_APP"] = "YES"
        app.launch()
        return app
    }

    @MainActor private func linksFromOtherMusicAppsRow(
        in app: XCUIApplication, language: ListingLanguage = .english
    ) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", language.linksFromOtherMusicApps)).firstMatch
    }

    @MainActor private func expectTheRow(
        in app: XCUIApplication, toSay state: String, language: ListingLanguage = .english, line: UInt = #line
    ) {
        let row = linksFromOtherMusicAppsRow(in: app, language: language)
        XCTAssertTrue(
            meets("label ENDSWITH %@", state, row, within: iOSsAnswer),
            "the row doesn't say \(state): \(row.exists ? row.label : "no row")", line: line)
    }

    /// iOS says whether Allow Extension is on within a second, and on a slow runner later.
    private let iOSsAnswer: TimeInterval = 25

    @MainActor private func expectStep(
        _ title: String, isDone: Bool, in app: XCUIApplication, language: ListingLanguage = .english,
        line: UInt = #line
    ) {
        let step = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", title))
            .firstMatch
        // A List builds only what is near the screen, and at the largest text size the switch fills it.
        for _ in 1...4 where !step.appears(within: 5) {
            app.swipeUp()
            Thread.sleep(forTimeInterval: 2)
        }
        XCTAssertTrue(step.exists, "no \(title)", line: line)
        XCTAssertTrue(
            meets(isDone ? "value == %@" : "value != %@", language.done, step, within: iOSsAnswer),
            "\(title) isn't \(isDone ? "done" : "left to do")", line: line)
    }

    private let noSongPage = "song-page?to=https://stand-in.test/paste/v1/bops/not-a-song"

    @MainActor private func expectTheSongPageWholeAndUsable(in safari: XCUIApplication) {
        XCTAssertNotNil(waitUntilTheSongPageShows(.thePage, within: 30), "the song's page isn't back")
        let play = safari.buttons["Play"]
        XCTAssertTrue(play.waitForExistence(timeout: 10), "no Play on the song's page")
        play.tap()
        XCTAssertTrue(safari.buttons["Playing"].waitForExistence(timeout: 5), "the song's page doesn't take a tap")
    }

    private func standIn(_ path: String) throws -> URL {
        let standIn = try XCTUnwrap(
            ProcessInfo.processInfo.environment["STAND_IN"], "the workflow passes TEST_RUNNER_STAND_IN")
        return try XCTUnwrap(URL(string: "\(standIn)/\(path)"))
    }

    @MainActor func testTheShareCardWaitingThenGivingUp() {
        expectAWaitThenTheGiveUp(on: shareCard("bop/v1/bops/answers-after-20-s"), named: "share-card")
    }

    @MainActor func testTheShareCardOfOpenInMyMusicAppWaitingThenGivingUp() {
        let app = launchShareCard(
            ["-ShareCardSentOn", "https://stand-in.test/bop/v1/bops/answers-after-20-s"], in: nil)
        expectAWaitThenTheGiveUp(on: app, named: "open-in-my-music-app")
    }

    @MainActor private func expectAWaitThenTheGiveUp(on app: XCUIApplication, named name: String) {
        let waiting = waitingShareCard(in: app)
        XCTAssertTrue(waiting.appears(within: answered), "no waiting Share card")
        let shown = Date()
        XCTAssertEqual(waiting.label, "Close", "the ✕ isn't read as Close")
        expectNoWords(on: app)
        // 3 s is past the 2 s after which a screen reader is told more, and far from the give-up at 10 s.
        sleep(until: 3, after: shown)
        XCTAssertTrue(waiting.exists, "the card stopped waiting within 3 s")
        expectNoWords(on: app)
        capture("\(name)-waiting", of: app)

        let notAnswering = app.staticTexts["A music service isn't answering right now. Try again in a minute."]
        XCTAssertTrue(notAnswering.appears(within: 15), "didn't give up at 10 s")
        let tryAgain = app.buttons["Try again"]
        XCTAssertTrue(tryAgain.exists, "no Try again where trying again can help")
        XCTAssertTrue(app.buttons["Close"].exists, "no Close beside Try again")
        capture("\(name)-not-answering", of: app)
        if picturesOnly { return }

        tryAgain.tap()
        XCTAssertTrue(waiting.appears(within: 5), "Try again didn't bop again")
        expectNoWords(on: app)
    }

    @MainActor func testARefusalOnTheShareCard() {
        let app = shareCard("paste/v1/bops/not-a-source-music-app")
        let refusal = app.staticTexts["Tidal links can't be converted yet."]
        // The first request from a simulator just booted can take longer than the Share card waits.
        let tryAgain = app.buttons["Try again"]
        for _ in 1...2 where !refusal.appears(within: answered) && tryAgain.exists {
            tryAgain.tap()
        }
        XCTAssertTrue(refusal.appears(within: answered), "no refusal, or one with its hint")
        XCTAssertTrue(app.buttons["Close"].exists, "no Close")
        XCTAssertFalse(app.buttons["Try again"].exists, "Try again where trying again can't help")
        capture("share-card-refusal", of: app)
    }

    @MainActor func testTheShareCardWhenTheBoppinAppDidNotOpen() {
        let app = shareCardDidNotOpen()
        XCTAssertTrue(app.staticTexts["Something went wrong"].appears(within: 10), "no Something went wrong")
        XCTAssertTrue(app.buttons["Close"].exists, "no Close")
        XCTAssertFalse(app.buttons["Try again"].exists, "Try again where trying again can't help")
        capture("share-card-did-not-open", of: app)
    }

    @MainActor func testTheShareCardInGerman() throws {
        try XCTSkipIf(largestText, "The Share card in German is left out of the largest text size pass")
        try XCTSkipIf(theme != "light", "The Share card in German is looked at in light alone")

        let waiting = shareCard("bop/v1/bops/answers-after-20-s", in: .german)
        let close = waitingShareCard(in: waiting)
        XCTAssertTrue(close.appears(within: answered), "no waiting Share card in German")
        let shown = Date()
        XCTAssertEqual(close.label, "Schließen", "the ✕ isn't read as Schließen")
        sleep(until: 3, after: shown)
        XCTAssertTrue(close.exists, "the card stopped waiting within 3 s")
        expectNoWords(on: waiting)
        lookAt("share-card-waiting-de")
        waiting.terminate()

        let refused = shareCard("paste/v1/bops/not-a-source-music-app", in: .german)
        let refusal = refused.staticTexts["Links von Tidal lassen sich noch nicht umwandeln."]
        let tryAgain = refused.buttons["Noch mal versuchen"]
        for _ in 1...2 where !refusal.appears(within: answered) && tryAgain.exists {
            tryAgain.tap()
        }
        XCTAssertTrue(refusal.appears(within: answered), "no refusal in German, or one with its hint")
        lookAt("share-card-refusal-de")
        refused.terminate()

        let didNotOpen = shareCardDidNotOpen(in: .german)
        XCTAssertTrue(
            didNotOpen.staticTexts["Etwas ist schiefgelaufen"].appears(within: 10), "no Something went wrong in German")
        XCTAssertTrue(didNotOpen.buttons["Schließen"].exists, "no Close in German")
        lookAt("share-card-did-not-open-de")
    }

    /// Counts the time the questions since `start` took: one took 7 s on the runner, and a full 3 s after it reached
    /// the Share card's give-up (iOS Devices run 49723128719).
    @MainActor private func sleep(until seconds: TimeInterval, after start: Date) {
        Thread.sleep(forTimeInterval: max(0, seconds - Date().timeIntervalSince(start)))
    }

    @MainActor private func expectNoWords(on app: XCUIApplication) {
        let words = app.staticTexts.allElementsBoundByIndex.map(\.label)
        XCTAssertEqual(words, [], "words on the waiting Share card")
    }

    @MainActor private func shareCard(_ answer: String, in language: ListingLanguage? = nil) -> XCUIApplication {
        launchShareCard(["-ShareCard", "https://stand-in.test/\(answer)"], in: language)
    }

    @MainActor private func shareCardDidNotOpen(in language: ListingLanguage? = nil) -> XCUIApplication {
        launchShareCard(["-ShareCardDidNotOpen", "YES"], in: language)
    }

    @MainActor private func launchShareCard(_ arguments: [String], in language: ListingLanguage?) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = arguments
        app.launchArguments += language?.launchArguments ?? []
        app.launch()
        return app
    }

    @MainActor func testAnUnknownMusicAppAndMoreAppsOpen() {
        let app = paste("bop/v1/bops/unknown-music-app")
        XCTAssertTrue(
            waitForAnswer(link("Open in Napster", in: app), in: app, timeout: answered),
            "no row for the unknown music app")
        capture("bop-page-unknown-music-app", of: app)
        let more = app.buttons["More apps"]
        XCTAssertTrue(more.exists, "no More apps")
        XCTAssertFalse(link("Open in Deezer", in: app).exists, "Deezer shows before More apps is opened")
        more.tap()
        XCTAssertTrue(link("Open in Deezer", in: app).appears(within: 5), "More apps didn't open")
        let footer = link("Privacy and terms", in: app)
        XCTAssertTrue(footer.appears(within: 5), "no footer under the music apps")
        // To the very end, so the picture is the same however far a swipe carries.
        swipeToTheEnd(past: footer, in: app)
        capture("bop-page-more-apps", of: app)
    }

    @MainActor func testSettingsSetsAndClearsTheSavedMusicApp() throws {
        try XCTSkipIf(largestText, "Settings is left out of the largest text size pass")
        let app = paste("bop/v1/bops/new-song")
        XCTAssertTrue(
            waitForAnswer(app.staticTexts["Never Gonna Give You Up"], in: app, timeout: answered), "no Bop page")
        let deezerRow = link("Open in Deezer", in: app)
        let spotifyRow = link("Open in Spotify", in: app)
        XCTAssertTrue(deezerRow.appears(within: 5), "no Deezer on the Bop page")
        XCTAssertGreaterThan(deezerRow.frame.minY, spotifyRow.frame.minY, "Deezer is before Spotify with none saved")

        goBack(in: app)
        XCTAssertFalse(app.keyboards.firstMatch.appears(within: 2), "the keyboard came back with the Paste screen")
        openSettings(in: app)
        let openLinksIn = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Open links in'")).firstMatch
        XCTAssertTrue(openLinksIn.appears(within: 10), "no Open links in in Settings")
        XCTAssertTrue(
            openLinksIn.label.contains("Ask each time"), "a Saved music app before one was set: \(openLinksIn.label)")
        XCTAssertTrue(link("Privacy and terms", in: app).exists, "no Privacy and terms in Settings")
        XCTAssertTrue(link("Source code", in: app).exists, "no Source code in Settings")
        XCTAssertTrue(
            app.navigationBars.descendants(matching: .any)["Settings"].exists, "VoiceOver isn't told it is on Settings")
        capture("settings", of: app)

        openOpenLinksIn(openLinksIn, in: app)
        let deezer = app.buttons["Deezer"]
        XCTAssertTrue(deezer.appears(within: answered), "the music apps weren't listed")
        capture("settings-open-links-in", of: app)
        if picturesOnly { return }
        deezer.tap()
        XCTAssertTrue(label(of: openLinksIn, contains: "Deezer"), "Settings doesn't say Deezer: \(openLinksIn.label)")

        goBack(in: app)
        XCTAssertFalse(app.keyboards.firstMatch.appears(within: 2), "the keyboard came back with the Paste screen")
        // In the same launch, as a Screens run starts each one with no Saved music app.
        pasteLink("bop/v1/bops/new-song", in: app)
        XCTAssertTrue(
            waitForAnswer(app.staticTexts["Never Gonna Give You Up"], in: app, timeout: answered), "no Bop page")
        XCTAssertTrue(deezerRow.appears(within: 5), "no Deezer on the Bop page")
        XCTAssertLessThan(
            deezerRow.frame.minY, spotifyRow.frame.minY, "the Saved music app isn't first on the Bop page")

        goBack(in: app)
        app.textFields.firstMatch.tap()
        XCTAssertTrue(app.keyboards.firstMatch.appears(within: 5), "no keyboard with the Paste box tapped")
        openSettings(in: app)
        XCTAssertTrue(openLinksIn.appears(within: 10), "no Open links in in Settings")
        openOpenLinksIn(openLinksIn, in: app)
        let askEachTime = app.buttons["Ask each time"]
        XCTAssertTrue(askEachTime.appears(within: 5), "no Ask each time")
        askEachTime.tap()
        XCTAssertTrue(
            label(of: openLinksIn, contains: "Ask each time"),
            "Settings still has a Saved music app: \(openLinksIn.label)")
        goBack(in: app)
        XCTAssertFalse(app.keyboards.firstMatch.appears(within: 2), "the keyboard came back with the Paste screen")
    }

    @MainActor func testLinksFromOtherMusicAppsInEnglish() {
        linksFromOtherMusicApps(in: .english)
    }

    @MainActor func testLinksFromOtherMusicAppsInGerman() throws {
        try XCTSkipIf(theme != "light", "Links from other music apps are looked at in German in light alone")
        linksFromOtherMusicApps(in: .german)
    }

    @MainActor private func linksFromOtherMusicApps(in language: ListingLanguage) {
        executionTimeAllowance = 600
        let app = settings(whereSafariAllows: nil, in: language)
        expectTheRow(in: app, toSay: language.off, language: language)
        capture("settings-catching-off-\(language.code)", of: app)
        openTheSetupPage(in: app, language: language)
        XCTAssertFalse(app.switches.firstMatch.isEnabled, "the switch works with no music app picked")
        captureSetup("no-music-app", of: app, in: language)
        goBack(in: app)
        pickDeezer(in: app, language: language)
        openTheSetupPage(in: app, language: language)
        XCTAssertFalse(app.switches.firstMatch.isEnabled, "the switch works before its two steps are done")
        expectStep("1. \(language.allowInSettings)", isDone: false, in: app, language: language)
        captureSetup("off", of: app, in: language)
        app.terminate()

        for (sites, picture) in [("none", "one-step-left"), ("some", "some-sites"), ("every", "on")]
        where !picturesOnly || sites == "every" {
            let app = settings(whereSafariAllows: sites, in: language)
            if sites == "every" {
                expectTheRow(in: app, toSay: language.on, language: language)
                capture("settings-catching-on-\(language.code)", of: app)
            }
            openTheSetupPage(in: app, language: language)
            XCTAssertEqual(app.switches.firstMatch.isEnabled, sites != "none", "the switch with \(sites) sites allowed")
            expectStep("1. \(language.allowInSettings)", isDone: true, in: app, language: language)
            captureSetup(picture, of: app, in: language)
            if sites == "every" {
                app.switches.firstMatch.turn(on: false)
                captureSetup("switched-off", of: app, in: language)
            }
            expectStep("2. \(language.allowInSafari)", isDone: sites == "every", in: app, language: language)
            if sites == "every" {
                goBack(in: app)
                expectTheRow(in: app, toSay: language.off, language: language)
                if largestText { captureTheEndOfSettings(of: app, in: language) }
            }
            app.terminate()
        }
    }

    @MainActor private func captureTheEndOfSettings(of app: XCUIApplication, in language: ListingLanguage) {
        let version = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Version'"))
        swipeToTheEnd(past: version.firstMatch, in: app)
        XCTAssertTrue(version.firstMatch.isHittable, "Version doesn't scroll into view")
        // Unscaled, its two lines are 41 pt tall together.
        XCTAssertGreaterThan(version.firstMatch.frame.height, 50, "Version doesn't grow with the text size")
        capture("settings-end-\(language.code)", of: app)
    }

    @MainActor private func settings(whereSafariAllows sites: String?, in language: ListingLanguage) -> XCUIApplication
    {
        let app = XCUIApplication()
        app.launchArguments = language.launchArguments
        if let sites {
            app.launchEnvironment["BOPPIN_SAFARI_EXTENSION"] = sites
            app.launchEnvironment["BOPPIN_KEEPS_SAVED_MUSIC_APP"] = "YES"
        }
        app.launch()
        openSettings(in: app, language: language)
        return app
    }

    @MainActor private func captureSetup(_ picture: String, of app: XCUIApplication, in language: ListingLanguage) {
        capture("catching-setup-\(picture)-\(language.code)", of: app)
        guard largestText, ["off", "one-step-left", "some-sites"].contains(picture) else { return }
        swipeToTheEnd(past: app.buttons[language.openASong], in: app)
        capture("catching-setup-\(picture)-end-\(language.code)", of: app)
    }

    @MainActor func testTheFirstOpenSlidesInEnglish() {
        theFirstOpenSlides(in: .english)
    }

    @MainActor func testTheFirstOpenSlidesInGerman() throws {
        try XCTSkipIf(theme != "light", "The First-open slides are looked at in German in light alone")
        theFirstOpenSlides(in: .german)
    }

    @MainActor private func theFirstOpenSlides(in language: ListingLanguage) {
        executionTimeAllowance = 600
        let app = firstOpen(in: language)
        let next = app.buttons[language.next]
        XCTAssertTrue(next.appears(within: 10), "no slide 1 on first open")
        expectHowToShare(in: app, language: language)
        XCTAssertFalse(
            link(language.linksFromOtherMusicApps, in: app).exists, "slide 1 leads to the setup page on first open")
        capture("first-open-how-to-share-\(language.code)", of: app)
        if largestText {
            swipeUp(to: app.staticTexts[language.tapMore], above: next, in: app)
            capture("first-open-how-to-share-words-\(language.code)", of: app)
        }

        let slide2 = app.staticTexts[language.whereLinksOpen]
        tap(next, until: slide2)
        XCTAssertTrue(slide2.exists, "no slide 2")
        let deezer = app.buttons["Deezer"]
        XCTAssertTrue(deezer.appears(within: answered), "the music apps weren't listed")
        // At the largest text size slide 2 is only on the way to slide 3.
        if largestText {
            swipeUp(to: deezer, above: app.buttons[language.notNow], in: app)
        } else {
            capture("first-open-where-links-open-\(language.code)", of: app)
        }

        let slide3 = app.staticTexts[language.sentASong]
        tap(deezer, until: slide3)
        XCTAssertTrue(slide3.exists, "no slide 3 after a pick on slide 2")
        let opensByItself = app.staticTexts[language.opensInDeezerByItself]
        XCTAssertTrue(
            app.staticTexts[language.shareItToOpenInDeezer].exists && opensByItself.exists,
            "slide 3 doesn't name both ways into Deezer")
        capture("first-open-sent-a-song-\(language.code)", of: app)
        let setUp = app.buttons[language.setUp]
        if largestText {
            swipeUp(to: opensByItself, above: setUp, in: app)
            capture("first-open-sent-a-song-end-\(language.code)", of: app)
        }
        if picturesOnly { return }

        let setupPage = app.switches.firstMatch
        tap(setUp, until: setupPage)
        XCTAssertTrue(setupPage.exists, "Set up didn't open the setup page")
        lookAt("first-open-setup-page-\(language.code)")
        app.buttons[language.done].tap()
        XCTAssertTrue(setupPage.waitForNonExistence(timeout: 5), "Done didn't close the slides")
        XCTAssertTrue(app.textFields.firstMatch.isHittable, "no Paste box after the slides")
    }

    @MainActor func testHowToShareInEnglish() {
        howToShare(in: .english)
    }

    @MainActor func testHowToShareInGerman() throws {
        try XCTSkipIf(theme != "light", "How to share is looked at in German in light alone")
        howToShare(in: .german)
    }

    @MainActor private func howToShare(in language: ListingLanguage) {
        let app = XCUIApplication()
        app.launchArguments = language.launchArguments
        app.launch()
        openSettings(in: app, language: language)
        let done = app.buttons[language.done]
        tap(app.buttons[language.howToShare], until: done)
        XCTAssertTrue(done.exists, "How to share didn't open")
        expectHowToShare(in: app, language: language)
        capture("how-to-share-\(language.code)", of: app)
        if picturesOnly { return }

        let tapMore = app.staticTexts[language.tapMore]
        swipeUp(to: tapMore, above: done, in: app)
        let toTheSetupPage = link(language.linksFromOtherMusicApps, in: app)
        XCTAssertTrue(toTheSetupPage.exists, "no link to the setup page in How to share")
        // Not its middle, which is between two lines of the text where the link breaks over them.
        toTheSetupPage.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.25)).tap()
        let setupPage = app.switches.firstMatch
        XCTAssertTrue(setupPage.appears(within: 5), "the link didn't lead to the setup page")
        lookAt("how-to-share-setup-page-\(language.code)")
        goBack(in: app)
        XCTAssertTrue(tapMore.appears(within: 5), "back from the setup page didn't lead to How to share")
        done.tap()
        XCTAssertTrue(done.waitForNonExistence(timeout: 5), "Done didn't close How to share")
    }

    @MainActor private func expectHowToShare(in app: XCUIApplication, language: ListingLanguage) {
        XCTAssertTrue(app.staticTexts[language.howToShare].exists, "How to share without its title")
        XCTAssertTrue(
            shareSheetPicture(in: app, saying: language.shareSheetActions).exists, "How to share without its picture")
        XCTAssertTrue(
            app.staticTexts[language.tapBoppin].exists && app.staticTexts[language.tapMore].exists,
            "How to share without its words")
        XCTAssertTrue(
            app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", language.wereYouSentIt)).firstMatch
                .exists, "How to share without its line for a person who was sent a song")
    }

    /// The audit sees only what is on screen.
    @MainActor private func swipeUp(to element: XCUIElement, above bar: XCUIElement, in app: XCUIApplication) {
        for _ in 1...10 where element.frame.maxY > bar.frame.minY {
            app.swipeUp()
        }
        Thread.sleep(forTimeInterval: 2)
        XCTAssertLessThanOrEqual(element.frame.maxY, bar.frame.minY, "\(element) doesn't scroll into view")
    }

    @MainActor private func shareSheetPicture(in app: XCUIApplication, saying actions: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", actions)).firstMatch
    }

    @MainActor private func firstOpen(in language: ListingLanguage? = nil) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_FIRST_OPEN"] = "YES"
        app.launchArguments += language?.launchArguments ?? []
        app.launch()
        return app
    }

    @MainActor func testNextTimeIsAskedOnceOnComingBackFromAMusicApp() throws {
        try XCTSkipIf(largestText, "\"next time?\" is left out of the largest text size pass")
        warmUpSafariOnce()
        let app = paste("bop/v1/bops/new-song")
        XCTAssertTrue(
            waitForAnswer(app.staticTexts["Never Gonna Give You Up"], in: app, timeout: answered), "no Bop page")
        let deezer = link("Open in Deezer", in: app)
        XCTAssertTrue(deezer.appears(within: 5), "no Deezer on the Bop page")
        for _ in 1...10 where !deezer.isHittable {
            app.swipeUp()
        }
        let safari = XCUIApplication.safari
        // Brought back from Safari, the next test's launch now and then still showed a back link to it.
        defer {
            app.terminate()
            safari.terminate()
            XCUIDevice.shared.press(.home)
        }

        let question = app.staticTexts["Go straight to Deezer next time?"]
        deezer.tap()
        // Safari is waited for: on the runner boppin's own state didn't read as gone within 10 s, though it had gone.
        XCTAssertTrue(safari.hasLaunched(within: 90), "the music app's link didn't open Safari")
        app.activate()
        XCTAssertTrue(question.appears(within: 10), "no \"next time?\" naming Deezer on coming back")
        // Over the cover, the status bar's colour, fading back from Safari's, changed from run to run.
        let footer = link("Privacy and terms", in: app)
        swipeToTheEnd(past: footer, in: app)
        capture("next-time", of: app)
        app.buttons["Not now"].tap()
        XCTAssertTrue(question.waitForNonExistence(timeout: 5), "Not now didn't close \"next time?\"")

        // On an iPad Safari stays in front beside boppin, so the wait below would pass at once, and boppin, brought
        // back while Safari opens, timed out launching.
        safari.terminate()
        deezer.tap()
        XCTAssertTrue(safari.hasLaunched(within: 90), "the music app's link didn't open Safari")
        app.activate()
        XCTAssertFalse(question.appears(within: 5), "\"next time?\" was asked twice")
    }

    @MainActor func testTheReceiversBopPageThroughAClaimedLink() throws {
        let app = XCUIApplication()
        app.launch()
        handClaimedLink(try XCTUnwrap(URL(string: "https://boppin.de/s/Ab3dE9xZ")), to: app)
        XCTAssertTrue(
            app.staticTexts["Never Gonna Give You Up"].appears(within: answered), "no Bop page for the Claimed link")
        XCTAssertTrue(app.buttons["Copy link"].exists, "no Copy on the Receiver's Bop page")
        capture("bop-page-receiver", of: app)
    }

    @MainActor func testAClaimedLinkOpenedWarmLandsOnTheBopPage() throws {
        try XCTSkipIf(largestText, "Opening a Claimed link is left out of the largest text size pass")
        try XCTSkipIf(picturesOnly, "Opening a Claimed link warm takes no picture")
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_OPENS_LATER"] = "https://boppin.de/s/Ab3dE9xZ"
        app.launch()
        XCTAssertTrue(app.textFields.firstMatch.appears(within: 10), "no Paste box before the Claimed link")
        XCTAssertTrue(
            app.staticTexts["Never Gonna Give You Up"].appears(within: answered),
            "no Bop page for the Claimed link opened warm")
        XCTAssertTrue(app.navigationBars.buttons.firstMatch.exists, "the Bop page isn't on the Claimed link's screen")
    }

    @MainActor func testAClaimedLinksWait() throws {
        try XCTSkipIf(largestText, "A Claimed link's wait is left out of the largest text size pass")
        let app = XCUIApplication()
        app.launch()
        handClaimedLink(try XCTUnwrap(URL(string: "https://boppin.de/s/HeldRead")), to: app)
        Thread.sleep(forTimeInterval: 2)
        capture("claimed-link-waiting", of: app)
        if picturesOnly { return }
        XCTAssertTrue(
            app.staticTexts["Never Gonna Give You Up"].appears(within: answered), "no Bop page after the wait")
    }

    @MainActor func testAClaimedLinksWaitWithASavedMusicAppGivesUpAt10s() throws {
        try XCTSkipIf(picturesOnly, "A Claimed link's wait with a Saved music app takes no picture")
        try XCTSkipIf(largestText, "A Claimed link's wait is left out of the largest text size pass")
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_KEEPS_SAVED_MUSIC_APP"] = "YES"
        app.launch()
        saveDeezer(in: app)
        handClaimedLink(try XCTUnwrap(URL(string: "https://boppin.de/s/HeldLong")), to: app)
        Thread.sleep(forTimeInterval: 2)
        XCTAssertFalse(app.staticTexts["Opening in Deezer"].exists, "\"Opening in Deezer\" drawn while the bop is read")

        let notAnswering = app.staticTexts.matching(
            NSPredicate(format: "label BEGINSWITH %@", "A music service isn't answering right now.")
        ).firstMatch
        XCTAssertTrue(notAnswering.appears(within: 15), "the Claimed link's wait didn't give up at 10 s")
        Thread.sleep(forTimeInterval: 1)
        assertFirstScreen(app, under: notAnswering)
        XCTAssertTrue(app.buttons["Try again"].exists, "no Try again after the give-up")
    }

    @MainActor func testOpeningAClaimedLinkAutoOpensTheSavedMusicApp() throws {
        try XCTSkipIf(largestText, "Opening a Claimed link is left out of the largest text size pass")
        warmUpSafariOnce()
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_KEEPS_SAVED_MUSIC_APP"] = "YES"
        app.launch()
        saveDeezer(in: app)
        let safari = XCUIApplication.safari
        defer {
            app.terminate()
            safari.terminate()
            XCUIDevice.shared.press(.home)
        }

        handClaimedLink(try XCTUnwrap(URL(string: "https://boppin.de/s/HeldRead")), to: app)
        XCTAssertTrue(safari.hasLaunched(within: 90), "Deezer's real link wasn't Auto-opened")
        app.activate()
        XCTAssertTrue(
            app.staticTexts["Never Gonna Give You Up"].appears(within: 10),
            "the Bop page didn't stay in boppin after Auto-open")
    }

    @MainActor func testAClaimedLinkWithNoConnectionEndsOnTheFirstScreen() throws {
        try XCTSkipIf(largestText, "A Claimed link's refusals are left out of the largest text size pass")
        let app = XCUIApplication()
        app.launch()
        handClaimedLink(try XCTUnwrap(URL(string: "https://boppin.de/s/NoAnswer")), to: app)
        Thread.sleep(forTimeInterval: 3)
        let tryAgain = app.buttons["Try again"]
        XCTAssertTrue(tryAgain.appears(within: answered), "no Try again for a read with no answer")
        assertFirstScreen(app, under: tryAgain)
        XCTAssertFalse(app.staticTexts["refusal"].exists, "a sentence with Try again where no answer came")
        capture("claimed-link-refused-no-connection", of: app)
    }

    @MainActor func testAClaimedLinkToAMissingBopEndsOnTheFirstScreen() throws {
        try XCTSkipIf(largestText, "A Claimed link's refusals are left out of the largest text size pass")
        let app = XCUIApplication()
        app.launch()
        handClaimedLink(try XCTUnwrap(URL(string: "https://boppin.de/s/AAAAAAAA")), to: app)
        Thread.sleep(forTimeInterval: 3)
        let said = app.staticTexts.matching(
            NSPredicate(format: "label BEGINSWITH %@", "That boppin link doesn't exist any more. Paste a")
        ).firstMatch
        XCTAssertTrue(said.appears(within: answered), "no message with its hint for a missing bop")
        assertFirstScreen(app, under: said)
        XCTAssertFalse(app.buttons["Try again"].exists, "Try again for a bop that doesn't exist")
        capture("claimed-link-refused-missing-bop", of: app)
    }

    @MainActor private func assertFirstScreen(_ app: XCUIApplication, under said: XCUIElement, line: UInt = #line) {
        XCTAssertFalse(
            app.navigationBars.buttons.firstMatch.exists, "the Claimed link's screen didn't close", line: line)
        let box = app.textFields.firstMatch
        XCTAssertTrue(box.exists, "no Paste box after the refusal", line: line)
        XCTAssertLessThan(said.frame.maxY, box.frame.minY, "the reason isn't above the Paste box", line: line)
        let held = box.value as? String ?? ""
        XCTAssertTrue(held.isEmpty || held == box.placeholderValue, "the Paste box isn't empty: \(held)", line: line)
        XCTAssertFalse(app.keyboards.firstMatch.exists, "a keyboard came with the refusal", line: line)
    }

    @MainActor func testAPasteAddressOverThePasteScreen() throws {
        try XCTSkipIf(largestText, "A paste address is left out of the largest text size pass")
        try XCTSkipIf(picturesOnly, "A paste address takes no picture")
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_KEEPS_SAVED_MUSIC_APP"] = "YES"
        app.launch()
        saveDeezer(in: app)

        handAddress(
            try XCTUnwrap(
                URL(string: "boppin://elsewhere?text=https%3A%2F%2Fstand-in.test%2Fbop%2Fv1%2Fbops%2Fnew-song")),
            to: app)
        XCTAssertFalse(app.buttons["Copy link"].appears(within: 5), "an address the boppin app doesn't know made a bop")
        XCTAssertTrue(
            app.textFields.firstMatch.isHittable, "an address the boppin app doesn't know left the Paste screen")

        handPasteAddress("https://stand-in.test/bop/v1/bops/new-song", to: app)
        XCTAssertTrue(
            waitForAnswer(app.staticTexts["Never Gonna Give You Up"], in: app, timeout: answered),
            "the address didn't land on the Maker's Bop page")
        XCTAssertTrue(app.buttons["Copy link"].exists, "no Copy on the Maker's Bop page")
        XCTAssertFalse(
            XCUIApplication.safari.wait(for: .runningForeground, timeout: 12),
            "the Maker arriving through the address was Auto-opened")
    }

    @MainActor func testAPasteAddressOverSettingsAndHowToShare() throws {
        try XCTSkipIf(largestText, "A paste address is left out of the largest text size pass")
        try XCTSkipIf(picturesOnly, "A paste address takes no picture")
        let app = XCUIApplication()
        app.launch()
        openSettings(in: app)
        let howToShare = app.buttons["How to share"]
        XCTAssertTrue(howToShare.appears(within: 10), "no How to share in Settings")
        tap(howToShare, until: app.buttons["Done"])
        XCTAssertTrue(app.buttons["Done"].exists, "How to share didn't open")

        handPasteAddress("https://stand-in.test/bop/v1/bops/new-song", to: app)
        XCTAssertTrue(
            waitForAnswer(app.staticTexts["Never Gonna Give You Up"], in: app, timeout: answered),
            "the address didn't land on the Bop page")
        XCTAssertFalse(app.buttons["Done"].exists, "How to share stayed open over the address's Bop page")
        backToThePasteScreen(in: app)
    }

    @MainActor func testAPasteAddressOverABopPage() throws {
        try XCTSkipIf(largestText, "A paste address is left out of the largest text size pass")
        try XCTSkipIf(picturesOnly, "A paste address takes no picture")
        let app = paste("bop/v1/bops/new-song")
        XCTAssertTrue(
            waitForAnswer(app.staticTexts["Never Gonna Give You Up"], in: app, timeout: answered), "no Bop page")

        handPasteAddress("https://stand-in.test/bop/v1/bops/store-listing-song", to: app)
        XCTAssertTrue(
            waitForAnswer(app.staticTexts["Blade Runner Blues"], in: app, timeout: answered),
            "the address didn't land on its Bop page")
        XCTAssertFalse(app.staticTexts["Never Gonna Give You Up"].exists, "the earlier Bop page is still showing")
        backToThePasteScreen(in: app)
    }

    @MainActor func testAPasteAddressOnTheFirstOpen() throws {
        try XCTSkipIf(largestText, "A paste address is left out of the largest text size pass")
        try XCTSkipIf(picturesOnly, "A paste address takes no picture")
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_FIRST_OPEN"] = "YES"
        app.launch()
        XCTAssertTrue(app.staticTexts["How to share"].appears(within: 10), "no slide 1 on first open")

        handPasteAddress("https://stand-in.test/bop/v1/bops/new-song", to: app)
        let next = app.buttons["Next"]
        XCTAssertTrue(next.appears(within: 10), "the slides didn't stay over the address")
        let slide2 = app.staticTexts["Where should boppin links open?"]
        tap(next, until: slide2)
        XCTAssertTrue(slide2.exists, "no slide 2")
        app.buttons["Not now"].tap()
        XCTAssertTrue(slide2.waitForNonExistence(timeout: 5), "Not now didn't close the slides")
        XCTAssertTrue(
            waitForAnswer(app.staticTexts["Never Gonna Give You Up"], in: app, timeout: answered),
            "no Bop page when the slides closed")
        XCTAssertTrue(app.buttons["Copy link"].exists, "no Copy on the Maker's Bop page")
    }

    @MainActor func testTheAddressOfTheMusicAppPickerOverABopPage() throws {
        try XCTSkipIf(largestText, "A Receiver's address is left out of the largest text size pass")
        try XCTSkipIf(picturesOnly, "A Receiver's address takes no picture")
        let app = paste("bop/v1/bops/new-song")
        XCTAssertTrue(
            waitForAnswer(app.staticTexts["Never Gonna Give You Up"], in: app, timeout: answered), "no Bop page")

        handMusicAppPickerAddress(to: app)
        pickDeezerInOpenLinksIn(in: app, picture: "open-links-in-over-a-bop-page")
        XCTAssertFalse(app.staticTexts["Never Gonna Give You Up"].exists, "the Bop page is still showing")
        openSettings(in: app)
        let openLinksIn = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Open links in'")).firstMatch
        XCTAssertTrue(label(of: openLinksIn, contains: "Deezer"), "Settings doesn't say Deezer: \(openLinksIn.label)")
    }

    @MainActor func testTheAddressOfTheMusicAppPickerDuringAClaimedLinksWait() throws {
        try XCTSkipIf(largestText, "A Receiver's address is left out of the largest text size pass")
        try XCTSkipIf(picturesOnly, "A Receiver's address takes no picture")
        let app = XCUIApplication()
        app.launch()
        handClaimedLink(try XCTUnwrap(URL(string: "https://boppin.de/s/HeldLong")), to: app)
        Thread.sleep(forTimeInterval: 2)

        handMusicAppPickerAddress(to: app)
        pickDeezerInOpenLinksIn(in: app, picture: "open-links-in-during-a-claimed-links-wait")
        XCTAssertFalse(
            app.buttons["Try again"].appears(within: 12), "the Claimed link's wait went on after the address")
    }

    @MainActor private func pickDeezerInOpenLinksIn(in app: XCUIApplication, picture: String) {
        let deezer = app.buttons["Deezer"]
        XCTAssertTrue(deezer.appears(within: answered), "the address didn't open Open links in")
        XCTAssertTrue(app.buttons["Ask each time"].exists, "not Open links in")
        lookAt(picture)
        deezer.tap()
        XCTAssertTrue(deezer.waitForNonExistence(timeout: 5), "picking a music app didn't close Open links in")
        XCTAssertTrue(app.textFields.firstMatch.isHittable, "no Paste box after the pick")
    }

    @MainActor func testTheAddressOfTheMusicAppPickerOnTheFirstOpen() throws {
        try XCTSkipIf(largestText, "A Receiver's address is left out of the largest text size pass")
        try XCTSkipIf(picturesOnly, "A Receiver's address takes no picture")
        let app = firstOpen()
        XCTAssertTrue(app.staticTexts["How to share"].appears(within: 10), "no slide 1 on first open")

        handMusicAppPickerAddress(to: app)
        let next = app.buttons["Next"]
        XCTAssertTrue(next.appears(within: 10), "the slides didn't stay over the address")
        let slide2 = app.staticTexts["Where should boppin links open?"]
        tap(next, until: slide2)
        XCTAssertTrue(slide2.exists, "no slide 2")
        let deezer = app.buttons["Deezer"]
        XCTAssertTrue(deezer.appears(within: answered), "the music apps weren't listed")
        deezer.tap()
        let slide3 = app.staticTexts["Sent a song from another music app?"]
        XCTAssertTrue(slide3.appears(within: 5), "no slide 3 after a pick on slide 2")
        app.buttons["Not now"].tap()
        XCTAssertTrue(slide3.waitForNonExistence(timeout: 5), "Not now didn't close the slides")
        XCTAssertFalse(app.buttons["Ask each time"].appears(within: 3), "asked for a music app again after slide 2")
        XCTAssertTrue(app.textFields.firstMatch.isHittable, "no Paste box after the slides")
    }

    @MainActor func testTheAddressOfABopPageIsNeverAutoOpened() throws {
        try XCTSkipIf(largestText, "A Receiver's address is left out of the largest text size pass")
        try XCTSkipIf(picturesOnly, "A Receiver's address takes no picture")
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_KEEPS_SAVED_MUSIC_APP"] = "YES"
        app.launch()
        saveDeezer(in: app)

        handAddress(try XCTUnwrap(URL(string: "boppin://bop?id=Ab3dE9xZ")), to: app)
        XCTAssertTrue(
            app.staticTexts["Never Gonna Give You Up"].appears(within: answered), "the address opened no Bop page")
        XCTAssertFalse(
            XCUIApplication.safari.wait(for: .runningForeground, timeout: 12), "the Bop page was Auto-opened")
        backToThePasteScreen(in: app)
    }

    @MainActor private func backToThePasteScreen(in app: XCUIApplication) {
        goBack(in: app)
        XCTAssertTrue(
            app.textFields.firstMatch.appears(within: 5),
            "back from the address's Bop page didn't lead to the Paste screen")
        XCTAssertFalse(
            app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Open links in'")).firstMatch.exists,
            "back led to Settings")
    }

    @MainActor func testTheStoreListingsScreensInEnglish() throws {
        try storeListingsScreens(in: .english)
    }

    @MainActor func testTheStoreListingsScreensInGerman() throws {
        try storeListingsScreens(in: .german)
    }

    @MainActor private func storeListingsScreens(in language: ListingLanguage) throws {
        try XCTSkipIf(largestText, "The store listing's screens are left out of the largest text size pass")
        try XCTSkipIf(theme != "light", "The store listing's screens are light")

        let search = listingApp(in: language)
        search.launch()
        let box = search.textFields.firstMatch
        XCTAssertTrue(box.appears(within: 10), "no Paste box")
        box.tap()
        box.typeText("vangelis blade")
        let song = search.buttons.matching(NSPredicate(format: "label CONTAINS 'Blade Runner Blues'")).firstMatch
        XCTAssertTrue(song.appears(within: answered), "no Blade Runner Blues in the Suggestions")
        XCTAssertTrue(
            search.buttons.matching(NSPredicate(format: "label CONTAINS 'Love Theme'")).firstMatch.exists,
            "not all five Suggestions")
        // Down, so the rows stay at their top while the drag puts the keyboard away.
        for _ in 1...3 where search.keyboards.firstMatch.exists {
            song.swipeDown()
            _ = search.keyboards.firstMatch.waitForNonExistence(timeout: 5)
        }
        XCTAssertFalse(search.keyboards.firstMatch.exists, "dragging the Suggestions left the keyboard up")
        capture("listing-song-search-\(language.code)", of: search)
        search.terminate()

        let bopPage = listingApp(in: language)
        bopPage.launch()
        pasteLink("bop/v1/bops/store-listing-song", in: bopPage, menuItem: language.paste)
        XCTAssertTrue(
            waitForAnswer(bopPage.staticTexts["Blade Runner Blues"], in: bopPage, timeout: answered), "no Bop page")
        let more = bopPage.buttons[language.moreApps]
        XCTAssertTrue(more.appears(within: 5), "no More apps")
        dragIntoView(more, in: bopPage)
        XCTAssertFalse(link(language.tidalSearch, in: bopPage).exists, "More apps isn't closed")
        capture("listing-bop-page-\(language.code)", of: bopPage)
    }

    @MainActor private func listingApp(in language: ListingLanguage) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = language.launchArguments
        app.launchEnvironment["BOPPIN_NO_STATUS_BAR"] = "YES"
        return app
    }

    /// Held at the end so it doesn't glide on: a swipe's glide varies, and the picture has to be the same each run.
    @MainActor private func dragIntoView(_ element: XCUIElement, in app: XCUIApplication) {
        let below = element.frame.maxY - (app.windows.firstMatch.frame.maxY - 40)
        guard below > 0 else { return }
        let start = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.85))
        start.press(
            forDuration: 0.1, thenDragTo: start.withOffset(CGVector(dx: 0, dy: -below)), withVelocity: .slow,
            thenHoldForDuration: 0.5)
        // The scroll indicator stays a moment before it fades, long enough for two screenshots to match with it in.
        Thread.sleep(forTimeInterval: 2)
    }

    @MainActor private func saveDeezer(in app: XCUIApplication) {
        openSettings(in: app)
        pickDeezer(in: app)
        goBack(in: app)
    }

    @MainActor private func pickDeezer(in app: XCUIApplication, language: ListingLanguage = .english) {
        let openLinksIn = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", language.openLinksIn))
            .firstMatch
        XCTAssertTrue(openLinksIn.appears(within: 10), "no Open links in in Settings")
        let deezer = app.buttons["Deezer"]
        tap(openLinksIn, until: deezer)
        XCTAssertTrue(deezer.appears(within: answered), "the music apps weren't listed")
        deezer.tap()
        XCTAssertTrue(label(of: openLinksIn, contains: "Deezer"), "Settings doesn't say Deezer: \(openLinksIn.label)")
        Thread.sleep(forTimeInterval: 1)
    }

    @MainActor func testHowToShareOpensSlide1() throws {
        try XCTSkipIf(largestText, "How to share is left out of the largest text size pass")
        try XCTSkipIf(picturesOnly, "How to share takes no picture")
        let app = paste("bop/v1/bops/new-song")
        XCTAssertTrue(
            waitForAnswer(app.staticTexts["Never Gonna Give You Up"], in: app, timeout: answered), "no Bop page")
        let howToShare = app.buttons["How to share"]
        XCTAssertTrue(howToShare.appears(within: 5), "no How to share in the Bop page's footer")
        for _ in 1...10 where !howToShare.isHittable {
            app.swipeUp()
        }
        howToShare.tap()
        closeSlide1(in: app)

        goBack(in: app)
        openSettings(in: app)
        let inSettings = app.buttons["How to share"]
        XCTAssertTrue(inSettings.appears(within: 10), "no How to share in Settings")
        inSettings.tap()
        closeSlide1(in: app)
    }

    @MainActor private func closeSlide1(in app: XCUIApplication) {
        let done = app.buttons["Done"]
        XCTAssertTrue(done.appears(within: 5), "How to share didn't open slide 1")
        XCTAssertTrue(
            shareSheetPicture(in: app, saying: ListingLanguage.english.shareSheetActions).exists,
            "slide 1 without its picture")
        XCTAssertFalse(app.buttons["Next"].exists, "slide 1 opened alone leads on to slide 2")
        done.tap()
        XCTAssertTrue(done.waitForNonExistence(timeout: 5), "Done didn't close slide 1")
    }

    @MainActor private func openSettings(in app: XCUIApplication, language: ListingLanguage = .english) {
        let settings = app.buttons[language.settings]
        XCTAssertTrue(settings.appears(within: 5), "no Settings button on the Paste screen")
        let openLinksIn = NSPredicate(format: "label BEGINSWITH %@", language.openLinksIn)
        tap(settings, until: app.buttons.matching(openLinksIn).firstMatch)
    }

    @MainActor private func openOpenLinksIn(_ openLinksIn: XCUIElement, in app: XCUIApplication) {
        tap(openLinksIn, until: app.buttons["Ask each time"])
    }

    /// On the iPad, XCTest now and then tapped and nothing happened, once with no point to tap at (hit point {-1, -1}),
    /// once just after failing to read the app's window (kAXErrorServerNotFound).
    @MainActor private func tap(_ element: XCUIElement, until shown: XCUIElement) {
        for _ in 1...3 where !shown.exists && element.exists {
            element.tap()
            _ = shown.appears(within: 5)
        }
    }

    @MainActor private func goBack(in app: XCUIApplication) {
        app.navigationBars.buttons.element(boundBy: 0).tap()
    }

    /// On a slow runner the label had changed only after 5 s.
    @MainActor private func label(of element: XCUIElement, contains text: String) -> Bool {
        meets("label CONTAINS %@", text, element, within: 15)
    }

    @MainActor private func meets(
        _ format: String, _ text: String, _ element: XCUIElement, within timeout: TimeInterval
    ) -> Bool {
        let met = XCTNSPredicateExpectation(predicate: NSPredicate(format: format, text), object: element)
        return XCTWaiter().wait(for: [met], timeout: timeout) == .completed
    }

    /// iOS 27 reads a SwiftUI `Link` as a link but iOS 26 doesn't, so `app.links` would miss it there.
    @MainActor private func link(_ label: String, in app: XCUIApplication) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
    }

    @MainActor private func paste(_ answer: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launch()
        pasteLink(answer, in: app)
        return app
    }

    @MainActor private func pasteLink(_ answer: String, in app: XCUIApplication, menuItem: String = "Paste") {
        let link = "https://stand-in.test/\(answer)"
        let box = app.textFields.firstMatch
        XCTAssertTrue(box.appears(within: 10), "no Paste box")
        // Typed in place of a paste, the link would arrive in pieces and bop the first piece.
        UIPasteboard.general.string = link
        box.tap()
        let pasteItem = app.menuItems[menuItem]
        // On a simulator just booted, a tap can land too late after the one before it to open the menu.
        for _ in 1...3 where !pasteItem.exists {
            box.tap()
            _ = pasteItem.appears(within: 5)
        }
        XCTAssertTrue(pasteItem.exists, "no edit menu with Paste on the Paste box")
        pasteItem.tap()
    }

    func testTheStandInServesTheSavedAnswers() async throws {
        let (data, response) = try await URLSession.shared.data(from: standIn("api/v1/music-apps"))
        XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, 200)
        let answer = try JSONSerialization.jsonObject(with: data) as? [String: Any]
        XCTAssertNotNil(answer?["musicApps"] as? [Any], "not the saved music apps answer")
    }

    private var largestText: Bool {
        ProcessInfo.processInfo.environment["TEXT_SIZE"] == "largest"
    }

    private var theme: String {
        ProcessInfo.processInfo.environment["THEME"] ?? "light"
    }

    private var picturesOnly: Bool {
        ProcessInfo.processInfo.environment["PICTURES_ONLY"] == "YES"
    }

    /// Sleeps through the glide and the bounce back: captured at once, the audit read the title moving under the
    /// navigation bar's edge (run 49702862341).
    @MainActor private func swipeToTheEnd(past footer: XCUIElement, in app: XCUIApplication) {
        for _ in 1...10 where !footer.isHittable {
            app.swipeUp()
        }
        app.swipeUp()
        Thread.sleep(forTimeInterval: 2)
    }

    @MainActor private func capture(_ screen: String, of app: XCUIApplication) {
        let name = take(screen, into: "SCREENS_DIR")
        switch ProcessInfo.processInfo.environment["AUDIT"] {
        case "YES": audit(app, screen: name, largestText: largestText)
        case "CLIPPED_TEXT": audit(app, screen: name, largestText: largestText, only: AccessibilityAudit.clippedText)
        default: break
        }
    }

    @MainActor private func lookAt(_ screen: String) {
        take(screen, into: "LOOKED_AT_DIR")
    }

    @MainActor @discardableResult private func take(_ screen: String, into folder: String) -> String {
        let name = "ios-\(screen)\(largestText ? "-largest-text" : "")-\(theme)"
        keepScreen(name, in: folder)
        return name
    }
}

private struct ListingLanguage {
    let code: String
    let locale: String
    let paste: String
    let moreApps: String
    let tidalSearch: String
    let settings: String
    let openLinksIn: String
    let linksFromOtherMusicApps: String
    let off: String
    let on: String
    let allowInSettings: String
    let allowInSafari: String
    let openASong: String
    let done: String
    let next: String
    let notNow: String
    let howToShare: String
    let shareSheetActions: String
    let tapBoppin: String
    let wereYouSentIt: String
    let tapMore: String
    let whereLinksOpen: String
    let sentASong: String
    let shareItToOpenInDeezer: String
    let opensInDeezerByItself: String
    let setUp: String

    var launchArguments: [String] { ["-AppleLanguages", "(\(code))", "-AppleLocale", locale] }

    static let english = ListingLanguage(
        code: "en", locale: "en_US", paste: "Paste", moreApps: "More apps", tidalSearch: "Tidal search",
        settings: "Settings", openLinksIn: "Open links in", linksFromOtherMusicApps: "Links from other music apps",
        off: "Off", on: "On", allowInSettings: "Allow it in Settings", allowInSafari: "Allow it in Safari",
        openASong: "Open a song", done: "Done", next: "Next", notNow: "Not now", howToShare: "How to share",
        shareSheetActions: "Share boppin link, Open in boppin and Open in my music app",
        tapBoppin: "Share a song, then tap boppin.",
        wereYouSentIt: "Were you sent it? Tap Open in my music app.", tapMore: "Don't see boppin? Tap More.",
        whereLinksOpen: "Where should boppin links open?", sentASong: "Sent a song from another music app?",
        shareItToOpenInDeezer: "Share the song you were sent, then tap this. It opens in Deezer.",
        opensInDeezerByItself:
            "Tap a song link, and it opens in Deezer by itself. For music apps you don't have.",
        setUp: "Set up")
    static let german = ListingLanguage(
        code: "de", locale: "de_DE", paste: "Einsetzen", moreApps: "Weitere Apps", tidalSearch: "In Tidal suchen",
        settings: "Einstellungen", openLinksIn: "Links öffnen in",
        linksFromOtherMusicApps: "Links aus anderen Musik-Apps", off: "Aus", on: "An",
        allowInSettings: "Erlaub es in den Einstellungen", allowInSafari: "Erlaub es in Safari",
        openASong: "Song öffnen", done: "Fertig", next: "Weiter", notNow: "Jetzt nicht", howToShare: "So teilst du",
        shareSheetActions: "boppin-Link teilen, In boppin öffnen und In meiner Musik-App öffnen",
        tapBoppin: "Teile einen Song und tippe auf boppin.",
        wereYouSentIt: "Wurde er dir geschickt? Tippe auf In meiner Musik-App öffnen.",
        tapMore: "Kein boppin zu sehen? Tippe auf Mehr.",
        whereLinksOpen: "Wo sollen sich boppin-Links öffnen?",
        sentASong: "Einen Song aus einer anderen Musik-App bekommen?",
        shareItToOpenInDeezer:
            "Teile den Song, den du bekommen hast, und tippe hierauf. Er öffnet sich in Deezer.",
        opensInDeezerByItself:
            "Tippe auf einen Songlink, und er öffnet sich von selbst in Deezer. Für Musik-Apps, die du nicht hast.",
        setUp: "Einrichten")
}
