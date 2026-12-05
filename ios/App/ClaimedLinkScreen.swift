import BoppinKit
import SwiftUI

/// A Claimed link opened for a Receiver: the record turning while the bop is read, with "Opening in …" when there is a
/// Saved music app to Auto-open; then the Receiver's Bop page, which stays in boppin after Auto-open; or why the link
/// can't be read, with Try again where that can help.
struct ClaimedLinkScreen: View {
    let opening: ClaimedLinkOpening

    var body: some View {
        Group {
            switch opening.state {
            case .reading:
                Reading(musicApp: opening.savedMusicApp?.name)
            case .refused(let refusal):
                Unread(refusal: refusal, canTryAgain: opening.canTryAgain) {
                    Task { await opening.tryAgain() }
                }
            case .bopPage(let page):
                BopPage(liveBop: page, maker: false)
            }
        }
        .navigationBarTitleDisplayMode(.inline)
        .task { await opening.open() }
    }
}

private struct Reading: View {
    let musicApp: String?

    var body: some View {
        VStack(spacing: 24) {
            TurningRecord(playing: true)
                .frame(width: 160, height: 160)
            if let musicApp {
                Text(Texts.openingIn(musicApp))
                    .scaledFont(size: 17, weight: .semibold, relativeTo: .body)
                    .foregroundStyle(.muted)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.updatesFrequently)
            }
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

/// No connection, with Try again; a missing bop, with its message alone. With no Paste box here, a refusal says its
/// own text without what to paste instead.
private struct Unread: View {
    let refusal: Refusal
    let canTryAgain: Bool
    let tryAgain: () -> Void

    var body: some View {
        let said = Texts.says(refusal, withHint: false)
        GeometryReader { geometry in
            // Scrolls only when the largest text sizes push it past the screen.
            ScrollView {
                VStack(spacing: 24) {
                    Text(said)
                        .scaledFont(size: 17, relativeTo: .body)
                        .multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityIdentifier("refusal")
                    if canTryAgain {
                        Button(action: tryAgain) {
                            Text(Texts.tryAgain)
                                .scaledFont(size: 15, weight: .medium, relativeTo: .subheadline)
                                .padding(.horizontal, 20)
                                .frame(minHeight: 48)
                                .foregroundStyle(Color(uiColor: .systemBackground))
                                .background(Color.primary, in: RoundedRectangle(cornerRadius: 12))
                        }
                    }
                }
                .padding(24)
                .frame(maxWidth: 468)
                .frame(maxWidth: .infinity, minHeight: geometry.size.height)
            }
            .scrollBounceBehavior(.basedOnSize)
        }
        .onAppear { AccessibilityNotification.Announcement(said).post() }
    }
}
