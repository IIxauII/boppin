#if DEBUG
import BoppinKit
import SwiftUI

struct ShareCardForScreens: View {
    enum Shows {
        case shared(String)
        case sentOn(String)
        case didNotOpen
    }

    let shows: Shows
    @State private var card = ShareCard(api: BoppinAPI(base: BuildSettings.main.apiBase))
    @State private var sending = SendingOn(
        savedMusicApp: MusicApp(id: "deezer", name: "Deezer"),
        api: BoppinAPI(base: BuildSettings.main.apiBase),
        ended: { _ in }
    )
    @State private var stage = ShareCardStage(up: true)

    static var named: Shows? {
        guard BuildSettings.main.screensRun else { return nil }
        if UserDefaults.standard.bool(forKey: "ShareCardDidNotOpen") { return .didNotOpen }
        if let link = UserDefaults.standard.string(forKey: "ShareCardSentOn") { return .sentOn(link) }
        return UserDefaults.standard.string(forKey: "ShareCard").map(Shows.shared)
    }

    var body: some View {
        ZStack {
            Backdrop()
            switch shows {
            case .shared(let shared):
                ShareCardView(card: card, stage: stage, tryAgain: { Task { await card.tryAgain() } }, leave: {})
                    .task { await card.bop(shared) }
            case .sentOn(let shared):
                ShareCardView(card: sending, stage: stage, tryAgain: { sending.tryAgain() }, leave: {})
                    .onAppear { sending.send(shared) }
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
#endif
