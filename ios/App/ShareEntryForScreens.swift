import BoppinKit
import SwiftUI

/// The Share entry's screens with no share sheet, for UI tests: a Screens run launches the boppin app with
/// `-ShareEntry <text>`, and it shows them as the Share entry does for that text shared, against the stand-in. Any
/// other build never reads it: in a person's hands, the share sheet is the Share entry's only way in.
struct ShareEntryForScreens: View {
    let shared: String
    @State private var entry = ShareEntry(api: BoppinAPI(base: BuildSettings.main.apiBase))

    /// The text a Screens run's launch names, or nil.
    static var sharedText: String? {
        guard BuildSettings.main.screensRun else { return nil }
        return UserDefaults.standard.string(forKey: "ShareEntry")
    }

    var body: some View {
        // Nothing to close here, and the Second share sheet is the Share entry's alone.
        ShareScreen(entry: entry, tryAgain: { Task { await entry.tryAgain() } }, close: {})
            .task { await entry.bop(shared) }
    }
}
