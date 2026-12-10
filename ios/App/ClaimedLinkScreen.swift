import BoppinKit
import SwiftUI
import UIKit

extension View {
    /// The addresses the boppin app is opened with. A Claimed link, through Associated Domains
    /// (`App/Boppin.entitlements`) or handed over by a UI test, shows over whatever the navigation stack shows; back
    /// leads to the Paste screen. Open in boppin's `PasteAddress` goes to the Paste box as a paste, and the Paste screen
    /// starts afresh on it. Any other address just opens the boppin app.
    func opensAddresses(claimed: Binding<ClaimedLinkOpening?>, pasteBox: PasteBox, saved: SavedMusicApp) -> some View {
        onOpenURL { url in
            if let address = PasteAddress(url) {
                claimed.wrappedValue = nil
                Task { await pasteBox.arrived(address.text) }
                return
            }
            guard let link = ClaimedLink(url) else { return }
            claimed.wrappedValue = ClaimedLinkOpening(link, savedMusicApp: saved.musicApp, api: BoppinAPI(base: BuildSettings.main.apiBase)) { realLink in
                // Its music app when that claims the address, else the browser: no check for the music app first.
                UIApplication.shared.open(BuildSettings.main.musicAppLink(realLink))
            }
        }
    }

    /// For the view inside the NavigationStack.
    func showsClaimedLinks(_ claimed: Binding<ClaimedLinkOpening?>) -> some View {
        navigationDestination(isPresented: Binding(get: { claimed.wrappedValue != nil }, set: { if !$0 { claimed.wrappedValue = nil } })) {
            if let opening = claimed.wrappedValue {
                // A second Claimed link while one shows starts afresh.
                ClaimedLinkScreen(opening: opening).id(ObjectIdentifier(opening))
            }
        }
    }
}

/// A Claimed link opened for a Receiver: the record turning while the bop is read, with "Opening in …" when there is a
/// Saved music app to Auto-open; then the Receiver's Bop page, which stays in boppin after Auto-open; or the refusal.
struct ClaimedLinkScreen: View {
    let opening: ClaimedLinkOpening

    var body: some View {
        Group {
            switch opening.state {
            case .reading:
                Reading(musicApp: opening.savedMusicApp?.name)
            case .refused(let refusal):
                ClaimedLinkRefused(refusal: refusal, canTryAgain: opening.canTryAgain) {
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

/// With no Paste box here, a refusal says its own text without what to paste instead.
private struct ClaimedLinkRefused: View {
    let refusal: Refusal
    let canTryAgain: Bool
    let tryAgain: () -> Void

    var body: some View {
        GeometryReader { geometry in
            // Scrolls only when the largest text sizes push it past the screen.
            ScrollView {
                VStack(spacing: 24) {
                    Refused(said: Texts.says(refusal, withHint: false), canTryAgain: canTryAgain, tryAgain: tryAgain)
                }
                .padding(24)
                .frame(maxWidth: 468)
                .frame(maxWidth: .infinity, minHeight: geometry.size.height)
            }
            .scrollBounceBehavior(.basedOnSize)
        }
    }
}
