import BoppinKit
import SwiftUI

@main
struct BoppinApp: App {
    @State private var pasteBox = PasteBox(api: BoppinAPI(base: BuildSettings.main.apiBase))
    @State private var savedMusicApp: SavedMusicApp
    @State private var firstOpen: FirstOpen
    @State private var catching = Self.catchingAtLaunch()

    init() {
        let saved = Self.savedMusicAppAtLaunch()
        _savedMusicApp = State(initialValue: saved)
        _firstOpen = State(initialValue: Self.firstOpenAtLaunch(saved: saved))
    }

    var body: some Scene {
        WindowGroup {
            Group {
                if let shows = ShareCardForScreens.named {
                    ShareCardForScreens(shows: shows)
                } else {
                    PasteScreen(box: pasteBox)
                        .firstOpenSlides()
                        .watchesComingBack()
                        .environment(savedMusicApp)
                        .environment(firstOpen)
                        .environment(catching)
                        .opensAddresses(pasteBox: pasteBox, saved: savedMusicApp, firstOpen: firstOpen)
                }
            }
            .statusBarHidden(Self.statusBarHidden)
        }
    }

    /// For the store listing's pictures: the simulator's own override can fix the status bar but not take it away.
    private static let statusBarHidden =
        BuildSettings.main.screensRun && ProcessInfo.processInfo.environment["BOPPIN_NO_STATUS_BAR"] == "YES"

    /// Reset so that a test that saves one never reorders another test's Bop page, and kept for a test that hands a
    /// Claimed link to the boppin app, which relaunches it.
    private static func savedMusicAppAtLaunch() -> SavedMusicApp {
        let saved = SavedMusicApp(movingFrom: .standard)
        if BuildSettings.main.screensRun, ProcessInfo.processInfo.environment["BOPPIN_KEEPS_SAVED_MUSIC_APP"] != "YES" {
            saved.reset()
        }
        return saved
    }

    /// A Screens run starts past the slides, so they never cover another test's screen.
    private static func firstOpenAtLaunch(saved: SavedMusicApp) -> FirstOpen {
        let firstOpen = FirstOpen(saved: saved)
        if BuildSettings.main.screensRun {
            firstOpen.reset(asNew: ProcessInfo.processInfo.environment["BOPPIN_FIRST_OPEN"] == "YES")
        }
        return firstOpen
    }

    /// A Screens run says which sites Safari lets the extension open, as only Catching's own tests turn it on, with "asked".
    private static func catchingAtLaunch() -> Catching {
        let sites = ProcessInfo.processInfo.environment["BOPPIN_SAFARI_EXTENSION"]
        guard BuildSettings.main.screensRun, sites != "asked" else {
            return Catching(isExtensionOn: SafariExtension.isOn)
        }
        let own = UserDefaults(suiteName: "screens-run")!
        own.removePersistentDomain(forName: "screens-run")
        if let sites { Catching.keepNote(["sites": sites], in: own) }
        return Catching(defaults: own) { sites != nil }
    }
}
