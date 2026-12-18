import BoppinKit
import SwiftUI

struct ShareCardForScreens: View {
    enum Shows {
        case shared(String)
        case didNotOpen
    }

    let shows: Shows
    @State private var card = ShareCard(api: BoppinAPI(base: BuildSettings.main.apiBase))
    @State private var stage = ShareCardStage(up: true)

    static var named: Shows? {
        guard BuildSettings.main.screensRun else { return nil }
        if UserDefaults.standard.bool(forKey: "ShareCardDidNotOpen") { return .didNotOpen }
        return UserDefaults.standard.string(forKey: "ShareCard").map(Shows.shared)
    }

    var body: some View {
        ZStack {
            Backdrop()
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
