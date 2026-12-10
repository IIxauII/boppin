import BoppinKit
import SwiftUI

/// The Share card with no share sheet, for UI tests: a Screens run launches the boppin app with `-ShareCard <text>`,
/// and it shows the card as the Share entry does for that text shared, against the stand-in, over a still backdrop of
/// its own in the music app's share sheet's place, so the dimming is in the picture. Any other build never reads it:
/// in a person's hands, the share sheet is the Share entry's only way in.
struct ShareCardForScreens: View {
    let shared: String
    @State private var card = ShareCard(api: BoppinAPI(base: BuildSettings.main.apiBase))
    @State private var stage = ShareCardStage(up: true)

    /// The text a Screens run's launch names, or nil.
    static var sharedText: String? {
        guard BuildSettings.main.screensRun else { return nil }
        return UserDefaults.standard.string(forKey: "ShareCard")
    }

    var body: some View {
        ZStack {
            Backdrop()
            // Nothing to leave to here, and the Second share sheet is the Share entry's alone.
            ShareCardView(card: card, stage: stage, tryAgain: { Task { await card.tryAgain() } }, leave: {})
        }
        .task { await card.bop(shared) }
    }
}

/// Rows of grey, standing in for a music app's share sheet: still, so the pictures compare, and hidden from VoiceOver,
/// as what is under the card is.
private struct Backdrop: View {
    var body: some View {
        VStack(spacing: 12) {
            ForEach(0..<8, id: \.self) { _ in
                RoundedRectangle(cornerRadius: 14)
                    .fill(Color(uiColor: .secondarySystemGroupedBackground))
                    .frame(height: 56)
            }
            Spacer(minLength: 0)
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(uiColor: .systemGroupedBackground))
        .accessibilityHidden(true)
    }
}
