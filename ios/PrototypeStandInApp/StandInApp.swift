import SwiftUI
import UIKit

/// PROTOTYPE for #244, never merged: another app. Its share extension stands in for a chat app's in the Second
/// share sheet, and its three buttons share what music apps share, so the first share sheet shows whether boppin's
/// predicate rule still takes each.
@main
struct StandInApp: App {
    var body: some Scene {
        WindowGroup { Shares() }
    }
}

struct Shares: View {
    private let link = URL(string: "http://localhost:8788/song?from=link")!
    private let text = "Listen to Blade Runner Blues by Vangelis http://localhost:8788/song?from=text"

    var body: some View {
        VStack(spacing: 28) {
            Text(Bundle.main.infoDictionary?["CFBundleDisplayName"] as? String ?? "Stand-in")
                .font(.title)
            Button("Share a link") { share([link]) }
            Button("Share a text with a link") { share([text]) }
            Button("Share a link and a text") { share([link, "Blade Runner Blues by Vangelis"]) }
        }
        .font(.title3)
    }

    private func share(_ items: [Any]) {
        let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
        let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
        scene?.keyWindow?.rootViewController?.present(sheet, animated: true)
    }
}
