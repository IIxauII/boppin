import BoppinKit
import SwiftUI
import UIKit
import XCTest

@testable import Boppin

@MainActor final class ScreenSnapshotsTests: XCTestCase {
    private var host: SnapshotHost!
    private var tempSuites: [String] = []
    private var activeTasks: [Task<Void, Never>] = []

    override func setUp() async throws {
        try await super.setUp()
        UIView.setAnimationsEnabled(false)
        host = SnapshotHost()
    }

    override func tearDown() async throws {
        for task in activeTasks { task.cancel() }
        activeTasks.removeAll()
        host.tearDown()
        host = nil
        for suite in tempSuites {
            UserDefaults(suiteName: suite)?.removePersistentDomain(forName: suite)
        }
        tempSuites.removeAll()
        UIView.setAnimationsEnabled(true)
        try await super.tearDown()
    }

    func testAllStaticScreens() async throws {
        let fixtures = try await Fixtures.load()

        for theme in SnapshotHost.Theme.allCases {
            try await capturePasteScreens(fixtures, theme: theme, largestText: false, into: .screens)
            try await captureBopPages(fixtures, theme: theme, largestText: false, into: .screens)
            try await captureShareCards(fixtures, theme: theme, largestText: false, into: .screens)
            try await captureClaimedLinks(fixtures, theme: theme)
            try await captureSettings(fixtures, theme: theme)
        }

        for (language, theme) in Self.localizedPasses {
            try await captureCatchingScreens(
                fixtures, language: language, theme: theme, largestText: false, into: .screens)
            try await captureFirstOpenAndHowToShare(
                fixtures, language: language, theme: theme, largestText: false, into: .screens)
        }

        for language in [SnapshotHost.Language.english, .german] {
            try await captureListingScreens(fixtures, language: language)
        }

        try await captureGermanShareCards(fixtures)
        try await captureLargestTextMatrix(fixtures)

        XCTAssertEqual(host.recordedScreens, Self.expectedComparedScreens)
        XCTAssertEqual(host.recordedScreens.count, 80)
    }

    private func capturePasteScreens(
        _ fixtures: Fixtures, theme: SnapshotHost.Theme, largestText: Bool, into destination: SnapshotHost.Destination
    ) async throws {
        let empty = PasteBox(api: Answers.neverAnsweringAPI())
        try await host.capture("paste-box", into: destination, theme: theme, largestText: largestText) {
            self.appEnvironment { PasteScreen(box: empty) }
        }

        let refused = PasteBox(makeBop: { _ in .refused(fixtures.notASourceRefusal) })
        await refused.arrived("https://stand-in.test/paste/v1/bops/not-a-source-music-app")
        try await host.capture("paste-box-refusal", into: destination, theme: theme, largestText: largestText) {
            self.appEnvironment { PasteScreen(box: refused) }
        }

        let waiting = PasteBox(makeBop: { _ in
            try? await Task.sleep(for: .seconds(600))
            return .refused(.notBoppinsAnswer)
        })
        let waitTask = Task { await waiting.arrived("https://stand-in.test/bop/v1/bops/answers-after-20-s") }
        await yieldUntil { waiting.state == .bopping }
        try await host.capture("paste-box-waiting", into: destination, theme: theme, largestText: largestText) {
            self.appEnvironment { PasteScreen(box: waiting) }
        }
        waitTask.cancel()

        let notAnswering = PasteBox(makeBop: { _ in .refused(.notBoppinsAnswer) })
        await notAnswering.arrived("https://stand-in.test/bop/v1/bops/answers-after-20-s")
        try await host.capture("paste-box-not-answering", into: destination, theme: theme, largestText: largestText) {
            self.appEnvironment { PasteScreen(box: notAnswering) }
        }

        let waitingPick = PasteBox(makeBop: { _ in
            try? await Task.sleep(for: .seconds(600))
            return .refused(.notBoppinsAnswer)
        })
        let pickSong = try XCTUnwrap(fixtures.heldPickSuggestions.first)
        let pickTask = Task { await waitingPick.pick(pickSong.link, cover: pickSong.cover) }
        await yieldUntil { waitingPick.state == .bopping }
        try await host.capture("paste-box-waiting-pick", into: destination, theme: theme, largestText: largestText) {
            self.appEnvironment { PasteScreen(box: waitingPick) }
        }
        pickTask.cancel()

        let suggested = PasteBox(
            makeBop: { _ in .refused(.notBoppinsAnswer) },
            suggest: { _ in .songs(fixtures.wordsSuggestions) },
            pause: .zero
        )
        await suggested.arrived("stand-in.test/paste/v1/suggestions/words")
        try await host.capture("paste-box-suggestions", into: destination, theme: theme, largestText: largestText) {
            self.appEnvironment { PasteScreen(box: suggested) }
        }
    }

    private func captureBopPages(
        _ fixtures: Fixtures, theme: SnapshotHost.Theme, largestText: Bool, into destination: SnapshotHost.Destination
    ) async throws {
        let makerPage = LiveBop(fixtures.newSong, looking: false, api: Answers.neverAnsweringAPI())
        try await host.capture("bop-page-maker", into: destination, theme: theme, largestText: largestText) {
            self.appEnvironment { self.pushed(BopPage(liveBop: makerPage, maker: true)) }
        }

        let receiverPage = LiveBop(fixtures.knownBop, looking: false, api: Answers.neverAnsweringAPI())
        try await host.capture("bop-page-receiver", into: destination, theme: theme, largestText: largestText) {
            self.appEnvironment { self.pushed(BopPage(liveBop: receiverPage, maker: false)) }
        }

        let unknownPage = LiveBop(fixtures.unknownMusicApp, looking: false, api: Answers.neverAnsweringAPI())
        try await host.capture(
            "bop-page-unknown-music-app", into: destination, theme: theme, largestText: largestText
        ) {
            self.appEnvironment { self.pushed(BopPage(liveBop: unknownPage, maker: true)) }
        }

        let moreAppsPage = LiveBop(fixtures.unknownMusicApp, looking: false, api: Answers.neverAnsweringAPI())
        try await host.capture(
            "bop-page-more-apps", into: destination, theme: theme, largestText: largestText, scroll: .bottom
        ) {
            self.appEnvironment { self.pushed(BopPage(liveBop: moreAppsPage, maker: true, moreAppsOpen: true)) }
        }
    }

    private func captureShareCards(
        _ fixtures: Fixtures, theme: SnapshotHost.Theme, largestText: Bool, into destination: SnapshotHost.Destination
    ) async throws {
        let waitingCard = ShareCard(api: Answers.neverAnsweringAPI())
        try await host.capture("share-card-waiting", into: destination, theme: theme, largestText: largestText) {
            self.shareCardShell(card: waitingCard)
        }

        let notAnsweringCard = ShareCard(api: Answers.notAnsweringAPI())
        await notAnsweringCard.bop("https://stand-in.test/bop/v1/bops/answers-after-20-s")
        try await host.capture("share-card-not-answering", into: destination, theme: theme, largestText: largestText) {
            self.shareCardShell(card: notAnsweringCard)
        }

        let refusedCard = ShareCard(
            api: try Answers.api(answering: "paste/answers/saved/v1/bops/not-a-source-music-app.json"))
        await refusedCard.bop("https://stand-in.test/paste/v1/bops/not-a-source-music-app")
        try await host.capture("share-card-refusal", into: destination, theme: theme, largestText: largestText) {
            self.shareCardShell(card: refusedCard)
        }

        try await host.capture("share-card-did-not-open", into: destination, theme: theme, largestText: largestText) {
            ZStack {
                Backdrop()
                ShareCardView(didNotOpen: ShareCardStage(up: true), leave: {})
            }
        }

        let deezer = MusicApp(id: "deezer", name: "Deezer")
        let waitingSending = SendingOn(savedMusicApp: deezer, api: Answers.neverAnsweringAPI(), ended: { _ in })
        try await host.capture(
            "open-in-my-music-app-waiting", into: destination, theme: theme, largestText: largestText
        ) {
            self.shareCardShell(card: waitingSending)
        }

        let notAnsweringSending = SendingOn(savedMusicApp: deezer, api: Answers.notAnsweringAPI(), ended: { _ in })
        notAnsweringSending.send("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")
        await yieldUntil { notAnsweringSending.refusal != nil }
        try await host.capture(
            "open-in-my-music-app-not-answering", into: destination, theme: theme, largestText: largestText
        ) {
            self.shareCardShell(card: notAnsweringSending)
        }
    }

    private func captureGermanShareCards(_ fixtures: Fixtures) async throws {
        let waitingCard = ShareCard(api: Answers.neverAnsweringAPI())
        try await host.capture("share-card-waiting-de", into: .lookedAt, theme: .light, language: .german) {
            self.shareCardShell(card: waitingCard)
        }

        let refusedCard = ShareCard(
            api: try Answers.api(answering: "paste/answers/saved/v1/bops/not-a-source-music-app.json"))
        await refusedCard.bop("https://stand-in.test/paste/v1/bops/not-a-source-music-app")
        try await host.capture("share-card-refusal-de", into: .lookedAt, theme: .light, language: .german) {
            self.shareCardShell(card: refusedCard)
        }

        try await host.capture("share-card-did-not-open-de", into: .lookedAt, theme: .light, language: .german) {
            ZStack {
                Backdrop()
                ShareCardView(didNotOpen: ShareCardStage(up: true), leave: {})
            }
        }
    }

    private func captureClaimedLinks(_ fixtures: Fixtures, theme: SnapshotHost.Theme) async throws {
        let waitingBox = PasteBox(api: Answers.neverAnsweringAPI())
        let heldLink = try XCTUnwrap(ClaimedLink(URL(string: "https://boppin.de/s/HeldRead")!))
        let heldOpening = ClaimedLinkOpening(
            heldLink, savedMusicApp: nil, api: Answers.neverAnsweringAPI(), openMusicApp: { _ in })
        try await host.capture(
            "claimed-link-waiting", into: .screens, theme: theme,
            afterLayout: {
                self.activeTasks.append(Task { await waitingBox.open(heldOpening) })
                await self.yieldUntil { waitingBox.state == .bopping && waitingBox.claimed != nil }
            },
            content: {
                self.appEnvironment { PasteScreen(box: waitingBox) }
            }
        )

        let noConnectionBox = PasteBox(api: Answers.failingAPI())
        let noAnswerLink = try XCTUnwrap(ClaimedLink(URL(string: "https://boppin.de/s/NoAnswer")!))
        let noConnectionOpening = ClaimedLinkOpening(
            noAnswerLink, savedMusicApp: nil, api: Answers.failingAPI(), openMusicApp: { _ in })
        await noConnectionBox.open(noConnectionOpening)
        try await host.capture("claimed-link-refused-no-connection", into: .screens, theme: theme) {
            self.appEnvironment { PasteScreen(box: noConnectionBox) }
        }

        let missingAPI = try Answers.api(answering: "bop/answers/saved/v1/bops/read/no-such-bop.json")
        let missingBox = PasteBox(api: missingAPI)
        let missingLink = try XCTUnwrap(ClaimedLink(URL(string: "https://boppin.de/s/AAAAAAAA")!))
        let missingOpening = ClaimedLinkOpening(
            missingLink, savedMusicApp: nil, api: missingAPI, openMusicApp: { _ in })
        await missingBox.open(missingOpening)
        try await host.capture("claimed-link-refused-missing-bop", into: .screens, theme: theme) {
            self.appEnvironment { PasteScreen(box: missingBox) }
        }
    }

    private func captureSettings(_ fixtures: Fixtures, theme: SnapshotHost.Theme) async throws {
        let saved = makeSaved()
        let list = await makeLoadedMusicAppsList(fixtures.musicApps, telling: saved)
        let catching = await makeCatching(sites: nil)
        try await host.capture("settings", into: .screens, theme: theme) {
            self.appEnvironment(saved: saved, catching: catching) {
                self.pushed(SettingsScreen(list: list))
            }
        }
        try await host.capture("settings-open-links-in", into: .screens, theme: theme) {
            self.appEnvironment(saved: saved, catching: catching) {
                self.pushed(MusicAppPicker(list: list).navigationBarTitleDisplayMode(.inline))
            }
        }
    }

    private func captureCatchingScreens(
        _ fixtures: Fixtures,
        language: SnapshotHost.Language,
        theme: SnapshotHost.Theme,
        largestText: Bool,
        into destination: SnapshotHost.Destination
    ) async throws {
        let deezer = MusicApp(id: "deezer", name: "Deezer")
        let noSaved = makeSaved()
        let listNoSaved = await makeLoadedMusicAppsList(fixtures.musicApps, telling: noSaved)
        let catchingOff = await makeCatching(sites: nil)

        try await host.capture(
            "settings-catching-off-\(language.rawValue)", into: destination, theme: theme, language: language,
            largestText: largestText
        ) {
            self.appEnvironment(saved: noSaved, catching: catchingOff) {
                self.pushed(SettingsScreen(list: listNoSaved))
            }
        }
        try await host.capture(
            "catching-setup-no-music-app-\(language.rawValue)", into: destination, theme: theme, language: language,
            largestText: largestText
        ) {
            self.appEnvironment(saved: noSaved, catching: catchingOff) {
                self.pushed(CatchingSetup())
            }
        }

        let withDeezer = makeSaved(deezer)
        let listWithDeezer = await makeLoadedMusicAppsList(fixtures.musicApps, telling: withDeezer)

        try await host.capture(
            "catching-setup-off-\(language.rawValue)", into: destination, theme: theme, language: language,
            largestText: largestText
        ) {
            self.appEnvironment(saved: withDeezer, catching: catchingOff) {
                self.pushed(CatchingSetup())
            }
        }
        if largestText {
            try await host.capture(
                "catching-setup-off-end-\(language.rawValue)", into: destination, theme: theme, language: language,
                largestText: true, scroll: .bottom
            ) {
                self.appEnvironment(saved: withDeezer, catching: catchingOff) {
                    self.pushed(CatchingSetup())
                }
            }
        }

        let includeIntermediate = theme == .light || largestText
        if includeIntermediate {
            let oneStepLeft = await makeCatching(sites: "none")
            try await host.capture(
                "catching-setup-one-step-left-\(language.rawValue)", into: destination, theme: theme,
                language: language, largestText: largestText
            ) {
                self.appEnvironment(saved: withDeezer, catching: oneStepLeft) {
                    self.pushed(CatchingSetup())
                }
            }
            if largestText {
                try await host.capture(
                    "catching-setup-one-step-left-end-\(language.rawValue)", into: destination, theme: theme,
                    language: language, largestText: true, scroll: .bottom
                ) {
                    self.appEnvironment(saved: withDeezer, catching: oneStepLeft) {
                        self.pushed(CatchingSetup())
                    }
                }
            }

            let someSites = await makeCatching(sites: "some")
            try await host.capture(
                "catching-setup-some-sites-\(language.rawValue)", into: destination, theme: theme, language: language,
                largestText: largestText
            ) {
                self.appEnvironment(saved: withDeezer, catching: someSites) {
                    self.pushed(CatchingSetup())
                }
            }
            if largestText {
                try await host.capture(
                    "catching-setup-some-sites-end-\(language.rawValue)", into: destination, theme: theme,
                    language: language, largestText: true, scroll: .bottom
                ) {
                    self.appEnvironment(saved: withDeezer, catching: someSites) {
                        self.pushed(CatchingSetup())
                    }
                }
            }
        }

        let catchingOn = await makeCatching(sites: "every")
        try await host.capture(
            "settings-catching-on-\(language.rawValue)", into: destination, theme: theme, language: language,
            largestText: largestText
        ) {
            self.appEnvironment(saved: withDeezer, catching: catchingOn) {
                self.pushed(SettingsScreen(list: listWithDeezer))
            }
        }
        try await host.capture(
            "catching-setup-on-\(language.rawValue)", into: destination, theme: theme, language: language,
            largestText: largestText
        ) {
            self.appEnvironment(saved: withDeezer, catching: catchingOn) {
                self.pushed(CatchingSetup())
            }
        }

        let switchedOff = await makeCatching(sites: "every", turnedOff: true)
        try await host.capture(
            "catching-setup-switched-off-\(language.rawValue)", into: destination, theme: theme, language: language,
            largestText: largestText
        ) {
            self.appEnvironment(saved: withDeezer, catching: switchedOff) {
                self.pushed(CatchingSetup())
            }
        }
        if largestText {
            try await host.capture(
                "settings-end-\(language.rawValue)", into: destination, theme: theme, language: language,
                largestText: true, scroll: .bottom
            ) {
                self.appEnvironment(saved: withDeezer, catching: switchedOff) {
                    self.pushed(SettingsScreen(list: listWithDeezer))
                }
            }
        }
    }

    private func captureFirstOpenAndHowToShare(
        _ fixtures: Fixtures,
        language: SnapshotHost.Language,
        theme: SnapshotHost.Theme,
        largestText: Bool,
        into destination: SnapshotHost.Destination
    ) async throws {
        try await host.capture(
            "first-open-how-to-share-\(language.rawValue)", into: destination, theme: theme, language: language,
            largestText: largestText
        ) {
            self.appEnvironment { HowToShareSlide(button: Texts.next, action: {}) }
        }
        if largestText {
            try await host.capture(
                "first-open-how-to-share-words-\(language.rawValue)", into: destination, theme: theme,
                language: language, largestText: true, scroll: .bottom
            ) {
                self.appEnvironment { HowToShareSlide(button: Texts.next, action: {}) }
            }
        }

        if !largestText {
            let noSaved = makeSaved()
            let list = await makeLoadedMusicAppsList(fixtures.musicApps, telling: noSaved)
            try await host.capture(
                "first-open-where-links-open-\(language.rawValue)", into: destination, theme: theme, language: language
            ) {
                self.appEnvironment(saved: noSaved) {
                    FirstOpenSlides(slide: .constant(.whereLinksOpen), list: list, done: {})
                }
            }
        }

        let withDeezer = makeSaved(MusicApp(id: "deezer", name: "Deezer"))
        let listWithDeezer = await makeLoadedMusicAppsList(fixtures.musicApps, telling: withDeezer)
        try await host.capture(
            "first-open-sent-a-song-\(language.rawValue)", into: destination, theme: theme, language: language,
            largestText: largestText
        ) {
            self.appEnvironment(saved: withDeezer) {
                FirstOpenSlides(slide: .constant(.sentASong), list: listWithDeezer, done: {})
            }
        }
        if largestText {
            try await host.capture(
                "first-open-sent-a-song-end-\(language.rawValue)", into: destination, theme: theme,
                language: language, largestText: true, scroll: .bottom
            ) {
                self.appEnvironment(saved: withDeezer) {
                    FirstOpenSlides(slide: .constant(.sentASong), list: listWithDeezer, done: {})
                }
            }
        }

        try await host.capture(
            "how-to-share-\(language.rawValue)", into: destination, theme: theme, language: language,
            largestText: largestText
        ) {
            self.appEnvironment { HowToShareSlide(button: Texts.done, action: {}) }
        }
    }

    private func captureListingScreens(_ fixtures: Fixtures, language: SnapshotHost.Language) async throws {
        let searchBox = PasteBox(
            makeBop: { _ in .refused(.notBoppinsAnswer) },
            suggest: { _ in .songs(fixtures.vangelisSuggestions) },
            pause: .zero
        )
        await searchBox.arrived("vangelis blade")
        try await host.capture(
            "listing-song-search-\(language.rawValue)", into: .screens, theme: .light, language: language
        ) {
            self.appEnvironment { PasteScreen(box: searchBox) }
        }

        let listingPage = LiveBop(fixtures.storeListingSong, looking: false, api: Answers.neverAnsweringAPI())
        try await host.capture(
            "listing-bop-page-\(language.rawValue)", into: .screens, theme: .light, language: language, scroll: .bottom
        ) {
            self.appEnvironment { self.pushed(BopPage(liveBop: listingPage, maker: true)) }
        }
    }

    private func captureLargestTextMatrix(_ fixtures: Fixtures) async throws {
        try await capturePasteScreens(fixtures, theme: .light, largestText: true, into: .lookedAt)
        try await captureBopPages(fixtures, theme: .light, largestText: true, into: .lookedAt)
        try await captureShareCards(fixtures, theme: .light, largestText: true, into: .lookedAt)
        for language in [SnapshotHost.Language.english, .german] {
            try await captureCatchingScreens(
                fixtures, language: language, theme: .light, largestText: true, into: .lookedAt)
            try await captureFirstOpenAndHowToShare(
                fixtures, language: language, theme: .light, largestText: true, into: .lookedAt)
        }
    }

    private func shareCardShell(card: any OnTheShareCard) -> some View {
        ZStack {
            Backdrop()
            ShareCardView(card: card, stage: ShareCardStage(up: true), tryAgain: {}, leave: {})
        }
    }

    private func pushed<V: View>(_ view: V) -> some View {
        NavigationStack(path: .constant([true])) {
            Color.clear.navigationDestination(for: Bool.self) { _ in view }
        }
    }

    private func appEnvironment<V: View>(
        saved: SavedMusicApp? = nil,
        catching: Catching? = nil,
        @ViewBuilder content: () -> V
    ) -> some View {
        let savedMusicApp = saved ?? makeSaved()
        let firstOpen = FirstOpen(saved: savedMusicApp, defaults: makeDefaults())
        firstOpen.reset(asNew: false)
        let catchingState = catching ?? Catching(defaults: makeDefaults()) { false }
        return content()
            .environment(savedMusicApp)
            .environment(firstOpen)
            .environment(catchingState)
    }

    private func makeDefaults() -> UserDefaults {
        let suite = "snapshots-\(UUID().uuidString)"
        tempSuites.append(suite)
        let defaults = UserDefaults(suiteName: suite)!
        defaults.removePersistentDomain(forName: suite)
        return defaults
    }

    private func makeSaved(_ musicApp: MusicApp? = nil) -> SavedMusicApp {
        let saved = SavedMusicApp(defaults: makeDefaults())
        if let musicApp { saved.save(musicApp) }
        return saved
    }

    private func makeLoadedMusicAppsList(_ musicApps: MusicApps, telling saved: SavedMusicApp) async -> MusicAppsList {
        let list = MusicAppsList(read: { .success(musicApps) })
        await list.load(telling: saved)
        return list
    }

    private func makeCatching(sites: String?, turnedOff: Bool = false) async -> Catching {
        let defaults = makeDefaults()
        if let sites { Catching.keepNote(["sites": sites], in: defaults) }
        let catching = Catching(defaults: defaults) { sites != nil }
        catching.cameToTheFront()
        await yieldUntil { catching.steps[0].isDone == (sites != nil) }
        if turnedOff { catching.turn(on: false) }
        return catching
    }

    private func yieldUntil(_ condition: () -> Bool) async {
        for _ in 0..<200 where !condition() {
            try? await Task.sleep(for: .milliseconds(5))
        }
    }

    private static let localizedPasses: [(SnapshotHost.Language, SnapshotHost.Theme)] = [
        (.english, .light),
        (.english, .dark),
        (.german, .light),
    ]

    private static let expectedComparedScreens: Set<String> = [
        "ios-bop-page-maker-dark",
        "ios-bop-page-maker-light",
        "ios-bop-page-more-apps-dark",
        "ios-bop-page-more-apps-light",
        "ios-bop-page-receiver-dark",
        "ios-bop-page-receiver-light",
        "ios-bop-page-unknown-music-app-dark",
        "ios-bop-page-unknown-music-app-light",
        "ios-catching-setup-no-music-app-de-light",
        "ios-catching-setup-no-music-app-en-dark",
        "ios-catching-setup-no-music-app-en-light",
        "ios-catching-setup-off-de-light",
        "ios-catching-setup-off-en-dark",
        "ios-catching-setup-off-en-light",
        "ios-catching-setup-on-de-light",
        "ios-catching-setup-on-en-dark",
        "ios-catching-setup-on-en-light",
        "ios-catching-setup-one-step-left-de-light",
        "ios-catching-setup-one-step-left-en-light",
        "ios-catching-setup-some-sites-de-light",
        "ios-catching-setup-some-sites-en-light",
        "ios-catching-setup-switched-off-de-light",
        "ios-catching-setup-switched-off-en-dark",
        "ios-catching-setup-switched-off-en-light",
        "ios-claimed-link-refused-missing-bop-dark",
        "ios-claimed-link-refused-missing-bop-light",
        "ios-claimed-link-refused-no-connection-dark",
        "ios-claimed-link-refused-no-connection-light",
        "ios-claimed-link-waiting-dark",
        "ios-claimed-link-waiting-light",
        "ios-first-open-how-to-share-de-light",
        "ios-first-open-how-to-share-en-dark",
        "ios-first-open-how-to-share-en-light",
        "ios-first-open-sent-a-song-de-light",
        "ios-first-open-sent-a-song-en-dark",
        "ios-first-open-sent-a-song-en-light",
        "ios-first-open-where-links-open-de-light",
        "ios-first-open-where-links-open-en-dark",
        "ios-first-open-where-links-open-en-light",
        "ios-how-to-share-de-light",
        "ios-how-to-share-en-dark",
        "ios-how-to-share-en-light",
        "ios-listing-bop-page-de-light",
        "ios-listing-bop-page-en-light",
        "ios-listing-song-search-de-light",
        "ios-listing-song-search-en-light",
        "ios-open-in-my-music-app-not-answering-dark",
        "ios-open-in-my-music-app-not-answering-light",
        "ios-open-in-my-music-app-waiting-dark",
        "ios-open-in-my-music-app-waiting-light",
        "ios-paste-box-dark",
        "ios-paste-box-light",
        "ios-paste-box-not-answering-dark",
        "ios-paste-box-not-answering-light",
        "ios-paste-box-refusal-dark",
        "ios-paste-box-refusal-light",
        "ios-paste-box-suggestions-dark",
        "ios-paste-box-suggestions-light",
        "ios-paste-box-waiting-dark",
        "ios-paste-box-waiting-light",
        "ios-paste-box-waiting-pick-dark",
        "ios-paste-box-waiting-pick-light",
        "ios-settings-catching-off-de-light",
        "ios-settings-catching-off-en-dark",
        "ios-settings-catching-off-en-light",
        "ios-settings-catching-on-de-light",
        "ios-settings-catching-on-en-dark",
        "ios-settings-catching-on-en-light",
        "ios-settings-dark",
        "ios-settings-light",
        "ios-settings-open-links-in-dark",
        "ios-settings-open-links-in-light",
        "ios-share-card-did-not-open-dark",
        "ios-share-card-did-not-open-light",
        "ios-share-card-not-answering-dark",
        "ios-share-card-not-answering-light",
        "ios-share-card-refusal-dark",
        "ios-share-card-refusal-light",
        "ios-share-card-waiting-dark",
        "ios-share-card-waiting-light",
    ]
}

private struct Fixtures {
    let newSong: Bop
    let knownBop: Bop
    let unknownMusicApp: Bop
    let storeListingSong: Bop
    let notASourceRefusal: Refusal
    let wordsSuggestions: [Suggestion]
    let vangelisSuggestions: [Suggestion]
    let heldPickSuggestions: [Suggestion]
    let musicApps: MusicApps

    static func load() async throws -> Fixtures {
        try await Fixtures(
            newSong: Answers.bop("bop/answers/saved/v1/bops/new-song.json"),
            knownBop: Answers.readBop("bop/answers/saved/v1/bops/read/known-bop.json"),
            unknownMusicApp: Answers.bop("bop/answers/by-hand/v1/bops/unknown-music-app.json"),
            storeListingSong: Answers.bop("bop/answers/saved/v1/bops/store-listing-song.json"),
            notASourceRefusal: Answers.refusal("paste/answers/saved/v1/bops/not-a-source-music-app.json"),
            wordsSuggestions: Answers.suggestions("paste/answers/saved/v1/suggestions/words.json"),
            vangelisSuggestions: Answers.suggestions("paste/answers/saved/v1/suggestions/vangelis-blade.json"),
            heldPickSuggestions: Answers.suggestions("paste/answers/by-hand/v1/suggestions/held-pick.json"),
            musicApps: Answers.musicApps("catalog/answers/saved/v1/music-apps/DE.json")
        )
    }
}
