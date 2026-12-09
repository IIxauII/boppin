import BoppinKit
import SwiftUI

@main
struct BoppinApp: App {
    @State private var pasteBox = PasteBox(api: BoppinAPI(base: BuildSettings.main.apiBase))
    @State private var claimed: ClaimedLinkOpening?
    @State private var savedMusicApp: SavedMusicApp
    @State private var firstOpen: FirstOpen
    // PROTOTYPE #262: the record drawn above the NavigationStack, and the covers it shares with the screens.
    @State private var flight = RecordFlight()
    @State private var covers = CoverArt()

    init() {
        _ = Prototype.launched
        let saved = Self.savedMusicAppAtLaunch()
        _savedMusicApp = State(initialValue: saved)
        _firstOpen = State(initialValue: Self.firstOpenAtLaunch(saved: saved))
        _ = Keyboard.shared
    }

    var body: some Scene {
        WindowGroup {
            Group {
                if let shared = ShareEntryForScreens.sharedText {
                    ShareEntryForScreens(shared: shared)
                } else {
                    PasteScreen(box: pasteBox, claimed: $claimed)
                        .overlay { FlightOverlay() }
                        .environment(flight)
                        .environment(covers)
                        .firstOpenSlides()
                        .watchesComingBack()
                        .environment(savedMusicApp)
                        .environment(firstOpen)
                        .opensClaimedLinks($claimed, saved: savedMusicApp)
                }
            }
            .statusBarHidden(Self.statusBarHidden)
        }
    }

    /// The store listing's pictures have no time or signal bars: their test launches with `BOPPIN_NO_STATUS_BAR=YES`,
    /// which only a Screens run reads. The simulator's own override can fix the bar but not take it away.
    private static let statusBarHidden = BuildSettings.main.screensRun && ProcessInfo.processInfo.environment["BOPPIN_NO_STATUS_BAR"] == "YES"

    /// In a Screens run each launch starts with none saved, so a test that saves one never reorders another test's
    /// Bop page; a test launches with `BOPPIN_KEEPS_SAVED_MUSIC_APP=YES` to keep it, because handing a Claimed link to
    /// the boppin app relaunches it.
    private static func savedMusicAppAtLaunch() -> SavedMusicApp {
        let saved = SavedMusicApp()
        if let musicApp = Prototype.savedMusicApp {
            saved.save(musicApp)
            return saved
        }
        if BuildSettings.main.screensRun || Prototype.on, ProcessInfo.processInfo.environment["BOPPIN_KEEPS_SAVED_MUSIC_APP"] != "YES" {
            saved.clear()
        }
        return saved
    }

    /// In a Screens run each launch starts past the slides with "next time?" still to ask, so the slides never cover
    /// another test's screen; the slides' own test launches with `BOPPIN_FIRST_OPEN=YES` to start as a new person.
    private static func firstOpenAtLaunch(saved: SavedMusicApp) -> FirstOpen {
        let firstOpen = FirstOpen(saved: saved)
        if BuildSettings.main.screensRun || Prototype.on {
            firstOpen.reset(asNew: ProcessInfo.processInfo.environment["BOPPIN_FIRST_OPEN"] == "YES")
        }
        return firstOpen
    }
}
