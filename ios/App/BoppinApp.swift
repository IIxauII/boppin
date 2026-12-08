import BoppinKit
import SwiftUI

@main
struct BoppinApp: App {
    @State private var pasteBox = PrototypeShare.pasteBox()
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
            Group {
                if let shared = ShareEntryForScreens.sharedText {
                    ShareEntryForScreens(shared: shared)
                } else {
                    PasteScreen(box: pasteBox, claimed: $claimed)
                        .firstOpenSlides()
                        .watchesComingBack()
                        .environment(savedMusicApp)
                        .environment(firstOpen)
                        .opensClaimedLinks($claimed, saved: savedMusicApp)
                        // PROTOTYPE for #235: the app flow's action hands its shared text over here.
                        .onOpenURL { link in PrototypeShare.take(link, box: pasteBox) }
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
        if BuildSettings.main.screensRun, ProcessInfo.processInfo.environment["BOPPIN_KEEPS_SAVED_MUSIC_APP"] != "YES" {
            saved.clear()
        }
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
