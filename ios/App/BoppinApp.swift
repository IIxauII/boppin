import BoppinKit
import SwiftUI
import UIKit

@main
struct BoppinApp: App {
    @State private var pasteBox = PasteBox(api: BoppinAPI(base: BuildSettings.main.apiBase))
    @State private var claimed: ClaimedLinkOpening?
    @State private var savedMusicApp: SavedMusicApp
    @State private var firstOpen: FirstOpen

    init() {
        let saved = Self.savedMusicAppAtLaunch()
        _savedMusicApp = State(initialValue: saved)
        _firstOpen = State(initialValue: Self.firstOpenAtLaunch(saved: saved))
        _ = Keyboard.shared
    }

    var body: some Scene {
        WindowGroup {
            if let shared = ShareEntryForScreens.sharedText {
                ShareEntryForScreens(shared: shared)
            } else {
                PasteScreen(box: pasteBox, claimed: $claimed)
                    .firstOpenSlides()
                    .watchesComingBack()
                    .environment(savedMusicApp)
                    .environment(firstOpen)
                    // A Claimed link, through Associated Domains (App/Boppin.entitlements), or handed to the app by a
                    // UI test.
                    .onOpenURL(perform: open)
            }
        }
    }

    private func open(_ url: URL) {
        guard let link = ClaimedLink(url) else { return }
        let saved = savedMusicApp.id.map { MusicApp(id: $0, name: savedMusicApp.name ?? $0) }
        claimed = ClaimedLinkOpening(link, savedMusicApp: saved, api: BoppinAPI(base: BuildSettings.main.apiBase)) { realLink in
            // Its music app when that claims the address, else the browser: no check for the app first.
            UIApplication.shared.open(realLink)
        }
    }

    /// In a Screens run each launch starts with none saved, so a test that saves one never reorders another test's
    /// Bop page.
    private static func savedMusicAppAtLaunch() -> SavedMusicApp {
        let saved = SavedMusicApp()
        if BuildSettings.main.screensRun { saved.clear() }
        return saved
    }

    /// In a Screens run each launch starts past the slides with "next time?" still to ask, so the slides never cover
    /// another test's screen; the slides' own test launches with `BOPPIN_FIRST_OPEN=YES` to start as a new person.
    private static func firstOpenAtLaunch(saved: SavedMusicApp) -> FirstOpen {
        let firstOpen = FirstOpen(saved: saved)
        if BuildSettings.main.screensRun {
            firstOpen.reset(asNew: ProcessInfo.processInfo.environment["BOPPIN_FIRST_OPEN"] == "YES")
        }
        return firstOpen
    }
}
