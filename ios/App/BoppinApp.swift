import BoppinKit
import SwiftUI

@main
struct BoppinApp: App {
    @State private var pasteBox = PasteBox(api: BoppinAPI(base: BuildSettings.main.apiBase))
    @State private var savedMusicApp: SavedMusicApp
    @State private var firstOpen: FirstOpen
    @State private var catching = Self.catchingAtLaunch()

    init() {
        #if DEBUG
        PaperGrain.prepareForAudit()
        #endif
        let saved = Self.savedMusicAppAtLaunch()
        _savedMusicApp = State(initialValue: saved)
        _firstOpen = State(initialValue: Self.firstOpenAtLaunch(saved: saved))
    }

    var body: some Scene {
        WindowGroup {
            Group {
                #if DEBUG
                if let shows = ShareCardForScreens.named {
                    ShareCardForScreens(shows: shows)
                } else {
                    mainScreen
                }
                #else
                mainScreen
                #endif
            }
            .statusBarHidden(Self.statusBarHidden)
        }
    }

    private var mainScreen: some View {
        PasteScreen(box: pasteBox)
            .firstOpenSlides()
            .watchesComingBack()
            .environment(savedMusicApp)
            .environment(firstOpen)
            .environment(catching)
            .opensAddresses(pasteBox: pasteBox, saved: savedMusicApp, firstOpen: firstOpen)
    }

    #if DEBUG
    /// For the store listing's pictures: the simulator's own override can fix the status bar but not take it away.
    private static let statusBarHidden =
        BuildSettings.main.screensRun && ProcessInfo.processInfo.environment["BOPPIN_NO_STATUS_BAR"] == "YES"
    #else
    private static let statusBarHidden = false
    #endif

    /// Reset so that a test that saves one never reorders another test's Bop page, and kept for a test that hands a
    /// Claimed link to the boppin app, which relaunches it.
    private static func savedMusicAppAtLaunch() -> SavedMusicApp {
        let saved = SavedMusicApp(movingFrom: .standard)
        #if DEBUG
        if BuildSettings.main.screensRun, ProcessInfo.processInfo.environment["BOPPIN_KEEPS_SAVED_MUSIC_APP"] != "YES" {
            saved.reset()
        }
        #endif
        return saved
    }

    /// A Screens run starts past the slides, so they never cover another test's screen.
    private static func firstOpenAtLaunch(saved: SavedMusicApp) -> FirstOpen {
        let firstOpen = FirstOpen(saved: saved)
        #if DEBUG
        if BuildSettings.main.screensRun {
            firstOpen.reset(asNew: ProcessInfo.processInfo.environment["BOPPIN_FIRST_OPEN"] == "YES")
        }
        #endif
        return firstOpen
    }

    /// A Screens run says which sites Safari lets the extension open, as only Catching's own tests turn it on, with "asked".
    private static func catchingAtLaunch() -> Catching {
        #if DEBUG
        let sites = ProcessInfo.processInfo.environment["BOPPIN_SAFARI_EXTENSION"]
        guard BuildSettings.main.screensRun, sites != "asked" else {
            return Catching(isExtensionOn: SafariExtension.isOn)
        }
        let own = UserDefaults(suiteName: "screens-run") ?? .standard
        own.removePersistentDomain(forName: "screens-run")
        if let sites { Catching.keepNote(["sites": sites], in: own) }
        return Catching(defaults: own) { sites != nil }
        #else
        return Catching(isExtensionOn: SafariExtension.isOn)
        #endif
    }
}
