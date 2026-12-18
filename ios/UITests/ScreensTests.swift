import UIKit
import XCTest

/// The boppin app's screens, for the iOS Screens workflow to compare with the
/// references `references.txt` names. A screen added to the app gets a `capture` here. A test waits for an
/// element with `appears(within:)` (`UITests/Appears.swift`), not `waitForExistence`, which looks less often.
///
/// On a PR the workflow runs every test light, and once more dark for the pictures alone: a tap does in dark what it
/// does in light, so a test with steps after its last `capture` leaves them with `if picturesOnly { return }`, and
/// one that takes no picture starts with `try XCTSkipIf(picturesOnly, …)`. A test that leaves the boppin app for
/// Safari starts with `warmUpSafariOnce()` and is named in the workflow's `LEAVE_FOR_SAFARI`: those run every night,
/// not on a PR. So does the pass light at the largest text size, which is for the Paste box, the Bop page, the Share
/// card and slide 1 of the First-open slides only: a test of any other screen, or of a system screen, starts with
/// `try XCTSkipIf(largestText, "<screen> is left out of the largest text size pass")`.
final class ScreensTests: XCTestCase {
    /// How long a pasted link waits for its answer: the first request from a simulator just booted
    /// has taken over 10 s on GitHub's runners.
    private let answered: TimeInterval = 30
    @MainActor private static var safariIsWarm = false

    /// Launches Safari once (`warmUpSafari`) before the first test that leaves for it. Not before every job's first
    /// test: a job whose tests stay in the boppin app would wait a minute or more for a Safari it never opens.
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

    /// A refusal that trying again can't help: the reason in the note above the box, no Try again, and the box holding
    /// the paste in full ink with no keyboard.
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

    /// A paste's wait shows no words: the keyboard drops and the box rests holding the paste, greyed. A music app that
    /// takes 20 s is given up on at 10 s with Try again, the box holding the paste in full ink; Try again waits again.
    /// The wait's picture is taken before the app is asked anything, once the keyboard has settled: on the runner one
    /// question has held the app for 20 s, past the give-up. Its reference pins what the wait shows.
    @MainActor func testAPastesWaitAndItsGiveUpAt10s() {
        let app = paste("bop/v1/bops/answers-after-20-s")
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

    /// A picked Suggestion's wait: its cover is the record's label at the pick, which a Screens run draws as boppin's
    /// missing-cover drawing. The stand-in's by-hand Suggestion names the bop answer it holds 20 s. The picture is
    /// taken before the app is asked anything, as the paste's wait's is.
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

    /// The Bop page's Share opens the system share sheet, its header naming the song in one line, as every build writes
    /// it (`../libs/bop/cases/song-line.json`).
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

    /// Typed words get five Suggestions above the box, the best match next to it, and the box rides the keyboard
    /// whole; picking the farthest lands on the Maker's Bop page. The words name the stand-in's saved answer for
    /// `POST /api/v1/suggestions`; a bare host and path is words to the boppin app. On the smallest iPhone, in iOS
    /// Devices, the five don't all fit and scroll under the top row.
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

        // Dragged by a row in view: `app.scrollViews` also finds the keyboard's, and the first of them is one.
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

    /// The Share entry from end to end, as a person uses it: share a page from Safari, tap boppin, the Share card
    /// shows over Safari's share sheet, and the Second share sheet rises in its place with the short link, its header
    /// naming the song. Safari shares the stand-in's own address, which names no saved answer, so the stand-in answers
    /// with its first bop's (`../tools/stand-in/`), Never Gonna Give You Up.
    @MainActor func testSharingFromSafariOpensTheSecondShareSheetWithTheShortLink() throws {
        try XCTSkipIf(largestText, "Safari's share sheets are left out of the largest text size pass")
        warmUpSafariOnce()
        let standIn = try XCTUnwrap(
            ProcessInfo.processInfo.environment["STAND_IN"], "the workflow passes TEST_RUNNER_STAND_IN")
        let page = try XCTUnwrap(URL(string: "\(standIn)/api/v1/music-apps"))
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

    /// Share boppin link from end to end: found at the end of Safari's action list, it does what the boppin tile does,
    /// the same Share card and the same Second share sheet naming the song. The stand-in answers as for the tile.
    @MainActor func testSharingFromSafariThroughShareBoppinLinkOpensTheSecondShareSheet() throws {
        try XCTSkipIf(largestText, "Safari's share sheets are left out of the largest text size pass")
        warmUpSafariOnce()
        let standIn = try XCTUnwrap(
            ProcessInfo.processInfo.environment["STAND_IN"], "the workflow passes TEST_RUNNER_STAND_IN")
        let page = try XCTUnwrap(URL(string: "\(standIn)/api/v1/music-apps"))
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

    /// Open in boppin from end to end: found at the end of Safari's action list, it brings the boppin app to the front
    /// with nothing of boppin's on the way, and the boppin app takes Safari's page as pasted: the stand-in answers as for
    /// the tile, so the Maker's Bop page follows. Then back in Safari, whose share sheet is closed.
    @MainActor func testSharingFromSafariThroughOpenInBoppinLandsOnTheBopPage() throws {
        try XCTSkipIf(largestText, "Safari's share sheets are left out of the largest text size pass")
        warmUpSafariOnce()
        let standIn = try XCTUnwrap(
            ProcessInfo.processInfo.environment["STAND_IN"], "the workflow passes TEST_RUNNER_STAND_IN")
        let page = try XCTUnwrap(URL(string: "\(standIn)/api/v1/music-apps"))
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

    /// The Share card waiting shows its record and ✕ alone, also past 2 s, then gives up at 10 s with Try again: the
    /// stand-in holds its answer 20 s.
    @MainActor func testTheShareCardWaitingThenGivingUp() {
        let app = shareCard("bop/v1/bops/answers-after-20-s")
        let waiting = waitingShareCard(in: app)
        XCTAssertTrue(waiting.appears(within: answered), "no waiting Share card")
        let shown = Date()
        XCTAssertEqual(waiting.label, "Close", "the ✕ isn't read as Close")
        expectNoWords(on: app)
        // The wait starts as the card shows, however slow the launch: 3 s on is past the 2 s a screen reader is told
        // more, and far from the give-up.
        sleep(until: 3, after: shown)
        XCTAssertTrue(waiting.exists, "the card stopped waiting within 3 s")
        expectNoWords(on: app)
        capture("share-card-waiting", of: app)

        let notAnswering = app.staticTexts["A music service isn't answering right now. Try again in a minute."]
        XCTAssertTrue(notAnswering.appears(within: 15), "didn't give up at 10 s")
        let tryAgain = app.buttons["Try again"]
        XCTAssertTrue(tryAgain.exists, "no Try again where trying again can help")
        XCTAssertTrue(app.buttons["Close"].exists, "no Close beside Try again")
        capture("share-card-not-answering", of: app)
        if picturesOnly { return }

        tryAgain.tap()
        XCTAssertTrue(waiting.appears(within: 5), "Try again didn't bop again")
        expectNoWords(on: app)
    }

    /// A refused share: its own text without "Paste a … song link", and Close alone.
    @MainActor func testARefusalOnTheShareCard() {
        let app = shareCard("paste/v1/bops/not-a-source-music-app")
        let refusal = app.staticTexts["Tidal links can't be converted yet."]
        // The first request from a simulator just booted can take longer than the Share card waits, which then gives
        // up with Try again: a person would tap it.
        let tryAgain = app.buttons["Try again"]
        for _ in 1...2 where !refusal.appears(within: answered) && tryAgain.exists {
            tryAgain.tap()
        }
        XCTAssertTrue(refusal.appears(within: answered), "no refusal, or one with its hint")
        XCTAssertTrue(app.buttons["Close"].exists, "no Close")
        XCTAssertFalse(app.buttons["Try again"].exists, "Try again where trying again can't help")
        capture("share-card-refusal", of: app)
    }

    /// Open in boppin's card when iOS didn't open the boppin app: "Something went wrong" with Close alone.
    @MainActor func testTheShareCardWhenTheBoppinAppDidNotOpen() {
        let app = shareCardDidNotOpen()
        XCTAssertTrue(app.staticTexts["Something went wrong"].appears(within: 10), "no Something went wrong")
        XCTAssertTrue(app.buttons["Close"].exists, "no Close")
        XCTAssertFalse(app.buttons["Try again"].exists, "Try again where trying again can't help")
        capture("share-card-did-not-open", of: app)
    }

    /// The Share card in German, waiting, refused with Close alone, and saying the boppin app didn't open:
    /// looked at, never compared.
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

    /// Sleeps until `seconds` after `start`, counting the questions asked since: slept after them, 3 s reached the
    /// Share card's give-up once a question had taken 7 s on the runner (iOS Devices run 49723128719).
    @MainActor private func sleep(until seconds: TimeInterval, after start: Date) {
        Thread.sleep(forTimeInterval: max(0, seconds - Date().timeIntervalSince(start)))
    }

    /// No words on the Share card, which stands alone over its still backdrop: neither "bopping" nor a line at 2 s.
    @MainActor private func expectNoWords(on app: XCUIApplication) {
        let words = app.staticTexts.allElementsBoundByIndex.map(\.label)
        XCTAssertEqual(words, [], "words on the waiting Share card")
    }

    /// The boppin app showing the Share card for a share of a link that names the stand-in's answer
    /// (`App/ShareCardForScreens.swift`), with no share sheet.
    @MainActor private func shareCard(_ answer: String, in language: ListingLanguage? = nil) -> XCUIApplication {
        launchShareCard(["-ShareCard", "https://stand-in.test/\(answer)"], in: language)
    }

    /// The boppin app showing the Share card as Open in boppin does when iOS didn't open the boppin app.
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

    /// The hand-written answer's Napster, which no boppin app has a mark for, shows in its place before the cut.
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
        // To the very end, so the screen is the same however far a swipe carries: one swipe past the footer.
        swipeToTheEnd(past: footer, in: app)
        capture("bop-page-more-apps", of: app)
    }

    /// Settings from the Paste screen's Settings button: the Saved music app set there moves to the front of the Bop
    /// page's music apps, and Ask each time clears it. A Screens run starts each launch with none saved
    /// (`BoppinApp`), so the second Bop page is pasted in the same launch.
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
        // SwiftUI gave the box its focus back here, and the box stayed at its rest behind the keyboard.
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
        pasteLink("bop/v1/bops/new-song", in: app)
        XCTAssertTrue(
            waitForAnswer(app.staticTexts["Never Gonna Give You Up"], in: app, timeout: answered), "no Bop page")
        XCTAssertTrue(deezerRow.appears(within: 5), "no Deezer on the Bop page")
        XCTAssertLessThan(
            deezerRow.frame.minY, spotifyRow.frame.minY, "the Saved music app isn't first on the Bop page")

        goBack(in: app)
        // Opened while typing, Settings must take the keyboard with it as the Bop page does.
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

    /// A new person's first open: how to share, then where boppin links open, left with Not now. Every other launch
    /// in a Screens run starts past the slides (`BoppinApp`). The largest text size pass takes slide 1 alone, the
    /// longest of the two.
    @MainActor func testTheFirstOpenSlides() throws {
        let app = firstOpen()
        XCTAssertTrue(app.staticTexts["How to share"].appears(within: 10), "no slide 1 on first open")
        XCTAssertTrue(
            shareSheetPicture(in: app, saying: "Share boppin link and Open in boppin").exists,
            "slide 1 without its picture")
        let more = app.staticTexts["Don't see boppin? Tap More."]
        XCTAssertTrue(
            app.staticTexts["Share a song, then tap boppin."].exists && more.exists, "slide 1 without its words")
        capture("first-open-how-to-share", of: app)
        if largestText {
            // The words are below the fold at this size, and the audit sees only what is on screen. Never compared,
            // so a swipe's glide is fine here.
            let next = app.buttons["Next"]
            for _ in 1...6 where more.frame.maxY > next.frame.minY {
                app.swipeUp()
            }
            Thread.sleep(forTimeInterval: 2)
            XCTAssertLessThanOrEqual(more.frame.maxY, next.frame.minY, "the words don't scroll into view above Next")
            capture("first-open-how-to-share-words", of: app)
            return
        }
        let next = app.buttons["Next"]
        let slide2 = app.staticTexts["Where should boppin links open?"]
        // On the iPad, XCTest once found no point to tap Next at (hit point {-1, -1}) and the tap went nowhere.
        for _ in 1...3 where !slide2.exists && next.exists {
            next.tap()
            _ = slide2.appears(within: 5)
        }
        XCTAssertTrue(slide2.exists, "no slide 2")
        XCTAssertTrue(app.buttons["Deezer"].appears(within: answered), "the music apps weren't listed")
        capture("first-open-where-links-open", of: app)
        if picturesOnly { return }
        app.buttons["Not now"].tap()
        XCTAssertTrue(
            app.staticTexts["Where should boppin links open?"].waitForNonExistence(timeout: 5),
            "Not now didn't close the slides")
        XCTAssertTrue(app.textFields.firstMatch.isHittable, "no Paste box after Not now")
    }

    /// Slide 1 in German, naming the actions as the share sheet does: looked at, never compared.
    @MainActor func testHowToShareInGerman() throws {
        try XCTSkipIf(largestText, "How to share in German is left out of the largest text size pass")
        try XCTSkipIf(theme != "light", "How to share in German is looked at in light alone")
        let app = firstOpen(in: .german)
        XCTAssertTrue(app.staticTexts["So teilst du"].appears(within: 10), "no slide 1 in German")
        XCTAssertTrue(
            shareSheetPicture(in: app, saying: "boppin-Link teilen und In boppin öffnen").exists,
            "slide 1's picture isn't described in German")
        XCTAssertTrue(
            app.staticTexts["Kein boppin zu sehen? Tippe auf Mehr."].exists, "slide 1 without its words in German")
        lookAt("first-open-how-to-share-de")
    }

    /// Slide 1's picture of the share sheet, read as one image whose description names the two actions.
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

    /// Coming back from the first music app opened asks "next time?"; coming back from the next one doesn't, after
    /// Not now. The music app's link opens in Safari, the simulator having no music app, at the stand-in's address
    /// (`BuildSettings.musicAppLink`).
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
        XCTAssertTrue(safari.hasLaunched(within: 90), "the music app's link didn't open Safari")
        app.activate()
        XCTAssertTrue(question.appears(within: 10), "no \"next time?\" naming Deezer on coming back")
        // To the very end, as for More apps: over the cover, the status bar's colour, fading back from Safari's, changed
        // from run to run.
        let footer = link("Privacy and terms", in: app)
        swipeToTheEnd(past: footer, in: app)
        capture("next-time", of: app)
        app.buttons["Not now"].tap()
        XCTAssertTrue(question.waitForNonExistence(timeout: 5), "Not now didn't close \"next time?\"")

        // On an iPad Safari stays in front beside boppin: still running foreground, it would pass the wait below at once,
        // and boppin, brought back while Safari opens, timed out launching.
        safari.terminate()
        deezer.tap()
        XCTAssertTrue(safari.hasLaunched(within: 90), "the music app's link didn't open Safari")
        app.activate()
        XCTAssertFalse(question.appears(within: 5), "\"next time?\" was asked twice")
    }

    /// A Receiver with no Saved music app opens a bop's short link cold, the boppin app relaunched with it, and lands on
    /// its Bop page in the boppin app. The stand-in answers the read with the saved known bop
    /// (`../libs/bop/answers/saved/v1/bops/read/`).
    @MainActor func testTheReceiversBopPageThroughAClaimedLink() throws {
        let app = XCUIApplication()
        app.launch()
        handClaimedLink(try XCTUnwrap(URL(string: "https://boppin.de/s/Ab3dE9xZ")), to: app)
        XCTAssertTrue(
            app.staticTexts["Never Gonna Give You Up"].appears(within: answered), "no Bop page for the Claimed link")
        XCTAssertTrue(app.buttons["Copy link"].exists, "no Copy on the Receiver's Bop page")
        capture("bop-page-receiver", of: app)
    }

    /// The same link opened warm, the boppin app running at rest: its screen is pushed over the first screen, and the
    /// Bop page grows in it.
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

    /// A Claimed link's wait with no Saved music app: the record alone, waiting where the sleeve will be, while the
    /// stand-in holds the read (`../libs/bop/answers/by-hand/v1/bops/read/held.json`'s `holdSeconds`). The push is left to end
    /// before the picture, with nothing asked meanwhile; then the Bop page.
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

    /// With Deezer saved the wait looks as it does without, "Opening in Deezer" only told to VoiceOver (#358). The read
    /// is held past the give-up at 10 s (`../libs/bop/answers/by-hand/v1/bops/read/held-past-give-up.json`), so Deezer
    /// is never Auto-opened. The give-up closes the screen, and the first screen's note says the paste's words, with
    /// Try again.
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

    /// With Deezer saved, the read the stand-in holds (`held.json`'s `holdSeconds`) ends in Deezer's real link Auto-opened, in Safari as the
    /// simulator has no Deezer, at the stand-in's address, and the Bop page stays in boppin.
    @MainActor func testOpeningAClaimedLinkAutoOpensTheSavedMusicApp() throws {
        try XCTSkipIf(largestText, "Opening a Claimed link is left out of the largest text size pass")
        warmUpSafariOnce()
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_KEEPS_SAVED_MUSIC_APP"] = "YES"
        app.launch()
        saveDeezer(in: app)
        let safari = XCUIApplication.safari
        // Brought back from Safari, the next test's launch now and then still showed a back link to it in the status bar.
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

    /// No answer at all: the stand-in closes the connection (`../libs/bop/answers/by-hand/v1/bops/read/no-answer.json`).
    /// The Claimed link's screen closes by itself and the first screen shows Try again alone above the empty Paste box,
    /// with no sentence (`../libs/paste/cases/the-wait.json`). The screen's slide out is left to end before anything is
    /// asked.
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

    /// A bop that doesn't exist: the first screen's note says so with what to paste instead, and has no Try again.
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

    /// The Claimed link's screen has closed: the first screen shows, its Paste box empty, at rest under the note
    /// `said`, with no keyboard.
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

    /// Open in boppin's address over the Paste screen: an address the boppin app doesn't know changes nothing; the
    /// address bops what it carries as a paste, and the Maker lands on its Bop page with Copy, never Auto-opened,
    /// though Deezer is saved and the bop has Deezer's real link
    /// (`../libs/bop/answers/saved/v1/bops/new-song.json`).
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

    /// Over Settings with How to share open, the address closes both and lands on its Bop page; back leads to the
    /// Paste screen.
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

    /// Over a Maker's Bop page, the address's Bop page takes its place; back leads to the Paste screen.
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

    /// On the very first open the slides stay over the address, the bop is made underneath, and its Bop page is there
    /// when they close.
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

    @MainActor private func backToThePasteScreen(in app: XCUIApplication) {
        goBack(in: app)
        XCTAssertTrue(
            app.textFields.firstMatch.appears(within: 5),
            "back from the address's Bop page didn't lead to the Paste screen")
        XCTAssertFalse(
            app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Open links in'")).firstMatch.exists,
            "back led to Settings")
    }

    /// The store listing's two screens of the boppin app, for `../tools/listing/` to lay out (spec #54). Light, with
    /// no status bar: the listing's images show none. The stand-in answers the words with the answer named for them
    /// (`../libs/paste/answers/saved/v1/suggestions/vangelis-blade.json`), so the Paste box shows what a person types.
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

    /// The boppin app in the language the store listing shows, with no status bar (`BoppinApp`).
    @MainActor private func listingApp(in language: ListingLanguage) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = language.launchArguments
        app.launchEnvironment["BOPPIN_NO_STATUS_BAR"] = "YES"
        return app
    }

    /// Drags the screen up until `element` ends a little above the bottom, held at the end so it doesn't glide on: the
    /// same distance each run, so the picture is the same. A swipe's glide varies.
    @MainActor private func dragIntoView(_ element: XCUIElement, in app: XCUIApplication) {
        let below = element.frame.maxY - (app.windows.firstMatch.frame.maxY - 40)
        guard below > 0 else { return }
        let start = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.85))
        start.press(
            forDuration: 0.1, thenDragTo: start.withOffset(CGVector(dx: 0, dy: -below)), withVelocity: .slow,
            thenHoldForDuration: 0.5)
        // The scroll indicator stays a moment before it fades, long enough for two screenshots to match: one run's
        // picture caught it, the other's didn't.
        Thread.sleep(forTimeInterval: 2)
    }

    @MainActor private func saveDeezer(in app: XCUIApplication) {
        openSettings(in: app)
        let openLinksIn = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Open links in'")).firstMatch
        XCTAssertTrue(openLinksIn.appears(within: 10), "no Open links in in Settings")
        openOpenLinksIn(openLinksIn, in: app)
        let deezer = app.buttons["Deezer"]
        XCTAssertTrue(deezer.appears(within: answered), "the music apps weren't listed")
        deezer.tap()
        XCTAssertTrue(label(of: openLinksIn, contains: "Deezer"), "Settings doesn't say Deezer: \(openLinksIn.label)")
        goBack(in: app)
    }

    /// How to share in the Bop page's footer and in Settings opens slide 1 alone, closed with Done.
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
            shareSheetPicture(in: app, saying: "Share boppin link and Open in boppin").exists,
            "slide 1 without its picture")
        XCTAssertFalse(app.buttons["Next"].exists, "slide 1 opened alone leads on to slide 2")
        done.tap()
        XCTAssertTrue(done.waitForNonExistence(timeout: 5), "Done didn't close slide 1")
    }

    @MainActor private func openSettings(in app: XCUIApplication) {
        let settings = app.buttons["Settings"]
        XCTAssertTrue(settings.appears(within: 5), "no Settings button on the Paste screen")
        tap(settings, until: app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Open links in'")).firstMatch)
    }

    /// Opens Open links in's list of music apps from Settings.
    @MainActor private func openOpenLinksIn(_ openLinksIn: XCUIElement, in app: XCUIApplication) {
        tap(openLinksIn, until: app.buttons["Ask each time"])
    }

    /// Taps `element` again, up to three times in all, while `shown` hasn't come and `element` is still there: on
    /// the iPad, XCTest now and then tapped and nothing happened, once with no point to tap at (hit point {-1, -1}),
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

    /// Asked every second or so, each time a snapshot of the screen: on a slow runner the label had changed only after 5 s.
    @MainActor private func label(of element: XCUIElement, contains text: String) -> Bool {
        let said = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label CONTAINS %@", text), object: element)
        return XCTWaiter().wait(for: [said], timeout: 15) == .completed
    }

    /// A SwiftUI `Link`, by its label: iOS 27 reads it as a link but iOS 26 doesn't, so `app.links` would miss it there.
    @MainActor private func link(_ label: String, in app: XCUIApplication) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
    }

    /// Pastes into the Paste box a link that names the stand-in's saved answer for `POST /api/v1/bops`
    /// (`../tools/stand-in/`), with the edit menu's Paste, as a person does.
    @MainActor private func paste(_ answer: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launch()
        pasteLink(answer, in: app)
        return app
    }

    /// `menuItem` is the edit menu's Paste in the app's language.
    @MainActor private func pasteLink(_ answer: String, in app: XCUIApplication, menuItem: String = "Paste") {
        let link = "https://stand-in.test/\(answer)"
        let box = app.textFields.firstMatch
        XCTAssertTrue(box.appears(within: 10), "no Paste box")
        UIPasteboard.general.string = link
        box.tap()
        let pasteItem = app.menuItems[menuItem]
        // Typed in place of a paste, the link would arrive in pieces and bop the first piece. On a
        // simulator just booted, a tap can land too late after the one before it to open the menu,
        // so the tap is tried again.
        for _ in 1...3 where !pasteItem.exists {
            box.tap()
            _ = pasteItem.appears(within: 5)
        }
        XCTAssertTrue(pasteItem.exists, "no edit menu with Paste on the Paste box")
        pasteItem.tap()
    }

    /// Proves the run's plumbing: a screen that reads the API reads the saved answers from here.
    func testTheStandInServesTheSavedAnswers() async throws {
        let standIn = try XCTUnwrap(
            ProcessInfo.processInfo.environment["STAND_IN"], "the workflow passes TEST_RUNNER_STAND_IN")
        let (data, response) = try await URLSession.shared.data(
            from: XCTUnwrap(URL(string: "\(standIn)/api/v1/music-apps")))
        XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, 200)
        let answer = try JSONSerialization.jsonObject(with: data) as? [String: Any]
        XCTAssertNotNil(answer?["musicApps"] as? [Any], "not the saved music apps answer")
    }

    /// The pass at the largest text size, which the workflow names in `TEXT_SIZE`.
    private var largestText: Bool {
        ProcessInfo.processInfo.environment["TEXT_SIZE"] == "largest"
    }

    /// `light` or `dark`, which the workflow names in `THEME`.
    private var theme: String {
        ProcessInfo.processInfo.environment["THEME"] ?? "light"
    }

    /// The pass that takes each screen and stops, which the workflow names in `PICTURES_ONLY`: the dark one.
    private var picturesOnly: Bool {
        ProcessInfo.processInfo.environment["PICTURES_ONLY"] == "YES"
    }

    /// Swipes until `footer` can be touched, then once more, and sleeps through the glide and the bounce back: captured
    /// at once, the audit read the title moving under the navigation bar's edge (run 49702862341).
    @MainActor private func swipeToTheEnd(past footer: XCUIElement, in app: XCUIApplication) {
        for _ in 1...10 where !footer.isHittable {
            app.swipeUp()
        }
        app.swipeUp()
        Thread.sleep(forTimeInterval: 2)
    }

    /// Takes the screen for the workflow to compare, then audits it as the run asks for in `AUDIT`: iOS Screens
    /// with every check, iOS Devices for clipped text alone.
    @MainActor private func capture(_ screen: String, of app: XCUIApplication) {
        let name = take(screen, into: "SCREENS_DIR")
        switch ProcessInfo.processInfo.environment["AUDIT"] {
        case "YES": audit(app, screen: name, largestText: largestText)
        case "CLIPPED_TEXT": audit(app, screen: name, largestText: largestText, only: AccessibilityAudit.clippedText)
        default: break
        }
    }

    /// Takes a screen that isn't boppin's own, such as the system's share sheet, or one of boppin's in its second
    /// language, whose English is compared and audited, to be looked at, never compared nor audited.
    @MainActor private func lookAt(_ screen: String) {
        take(screen, into: "LOOKED_AT_DIR")
    }

    /// Takes the screen, named `ios-<screen>-<theme>.png` as the screenshots branch names an app's
    /// pictures, `ios-<screen>-largest-text-<theme>.png` in the largest text size pass. The workflow names the
    /// theme in `THEME`.
    @MainActor @discardableResult private func take(_ screen: String, into folder: String) -> String {
        let name = "ios-\(screen)\(largestText ? "-largest-text" : "")-\(theme)"
        keepScreen(name, in: folder)
        return name
    }
}

/// A language of the store listing, with the words its tests find: the boppin app's from `../libs/texts`, the edit
/// menu's the system's.
private struct ListingLanguage {
    let code: String
    let locale: String
    let paste: String
    let moreApps: String
    /// Tidal's row, the first behind More apps.
    let tidalSearch: String

    /// Launches the boppin app in this language.
    var launchArguments: [String] { ["-AppleLanguages", "(\(code))", "-AppleLocale", locale] }

    static let english = ListingLanguage(
        code: "en", locale: "en_US", paste: "Paste", moreApps: "More apps", tidalSearch: "Tidal search")
    static let german = ListingLanguage(
        code: "de", locale: "de_DE", paste: "Einsetzen", moreApps: "Weitere Apps", tidalSearch: "In Tidal suchen")
}
