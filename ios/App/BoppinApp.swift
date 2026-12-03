import BoppinKit
import SwiftUI

@main
struct BoppinApp: App {
    @State private var pasteBox = PasteBox(api: BoppinAPI(base: BuildSettings.main.apiBase))

    var body: some Scene {
        WindowGroup {
            PasteScreen(box: pasteBox)
        }
    }
}
