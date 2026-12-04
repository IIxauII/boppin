import BoppinKit
import SwiftUI

@main
struct BoppinApp: App {
    @State private var pasteBox = PasteBox(api: BoppinAPI(base: BuildSettings.main.apiBase))

    init() {
        _ = Keyboard.shared
    }

    var body: some Scene {
        WindowGroup {
            if let shared = ShareEntryForScreens.sharedText {
                ShareEntryForScreens(shared: shared)
            } else {
                PasteScreen(box: pasteBox)
            }
        }
    }
}
