import BoppinKit
import SwiftUI

/// The Share card with no share sheet, for UI tests: a Screens run launches the boppin app with `-ShareCard <text>`,
/// and it shows the card as the Share entry does for that text shared, against the stand-in, or with
/// `-ShareCardDidNotOpen YES` as Open in boppin does when iOS didn't open the boppin app; over a still backdrop of its
/// own in the music app's share sheet's place, so the dimming is in the picture. Any other build never reads it: in a
/// person's hands, the share sheet is the entries' only way in.
struct ShareCardForScreens: View {
    enum Shows {
        case shared(String)
        case didNotOpen
    }

    let shows: Shows
    @State private var card = ShareCard(api: BoppinAPI(base: BuildSettings.main.apiBase))
    @State private var stage = ShareCardStage(up: true)

    /// What a Screens run's launch names, or nil.
    static var named: Shows? {
        guard BuildSettings.main.screensRun else { return nil }
        if UserDefaults.standard.bool(forKey: "ShareCardDidNotOpen") { return .didNotOpen }
        return UserDefaults.standard.string(forKey: "ShareCard").map(Shows.shared)
    }

    var body: some View {
        ZStack {
            Backdrop()
            // Nothing to leave to here, and the Second share sheet is the Share entry's alone.
            switch shows {
            case .shared(let shared):
                ShareCardView(card: card, stage: stage, tryAgain: { Task { await card.tryAgain() } }, leave: {})
                    .task { await card.bop(shared) }
            case .didNotOpen:
                ShareCardView(didNotOpen: stage, leave: {})
            }
        }
    }
}

/// Rows of grey in a music app's share sheet's place, still so the pictures compare.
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
