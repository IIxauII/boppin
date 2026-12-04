import BoppinKit
import SwiftUI

@main
struct BoppinApp: App {
    @State private var pasteBox = PasteBox(api: BoppinAPI(base: BuildSettings.main.apiBase))
    @State private var savedMusicApp = Self.savedMusicAppAtLaunch()

    init() {
        _ = Keyboard.shared
    }

    var body: some Scene {
        WindowGroup {
            if let shared = ShareEntryForScreens.sharedText {
                ShareEntryForScreens(shared: shared)
            } else {
                PasteScreen(box: pasteBox)
                    .environment(savedMusicApp)
            }
        }
    }

    /// In a Screens run each launch starts with none saved, so a test that saves one never reorders another test's
    /// Bop page.
    private static func savedMusicAppAtLaunch() -> SavedMusicApp {
        let saved = SavedMusicApp()
        if BuildSettings.main.screensRun { saved.clear() }
        return saved
    }
}
