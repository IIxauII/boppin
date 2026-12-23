import BoppinKit
import SafariServices
import UIKit

@MainActor enum SafariExtension {
    private static let id = "\(Bundle.main.bundleIdentifier ?? "boppin").safari"

    /// Bandcamp's own app takes none of its song pages, so these open in Safari with that app installed too.
    private static let song = URL(string: "https://c418.bandcamp.com/track/sweden")!
    private static let songOnAnotherSite = URL(string: "https://michellezauner.bandcamp.com/track/be-sweet")!

    /// Nil where iOS doesn't say: before 26.2, and where the question fails, as it did on 26.2 after 17 s (#406).
    static func isOn() async -> Bool? {
        guard #available(iOS 26.2, *) else { return nil }
        return try? await SFSafariExtensionManager.stateOfExtension(withIdentifier: id).isEnabled
    }

    /// The call meant for this opened only Settings' top page on iOS 27.2 and failed on 26.2 (#387), so the setup page
    /// writes the path out.
    static func openSettings() async {
        if #available(iOS 26.2, *) {
            do {
                try await SFSafariSettings.openExtensionsSettings(forIdentifiers: [id])
                return
            } catch {}
        }
        if let settings = URL(string: UIApplication.openSettingsURLString) {
            await UIApplication.shared.open(settings)
        }
    }

    static func openASong() {
        UIApplication.shared.open(BuildSettings.main.songPage(song))
    }

    /// Safari's page menu asks only on a site not yet allowed, and each artist's pages on Bandcamp are a site of their own.
    static func openASongOnAnotherSite() {
        UIApplication.shared.open(BuildSettings.main.songPage(songOnAnotherSite))
    }
}
