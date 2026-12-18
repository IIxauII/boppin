import BoppinKit
import SwiftUI
import UIKit

extension View {
    /// The addresses the boppin app is opened with. A Claimed link, through Associated Domains
    /// (`App/Boppin.entitlements`) or handed over by a UI test, is the first screen's wait under the link's screen,
    /// pushed over the Paste screen. Open in boppin's `PasteAddress` goes to the Paste box as a paste, and the Paste
    /// screen starts afresh on it. Any other address just opens the boppin app.
    func opensAddresses(pasteBox: PasteBox, saved: SavedMusicApp) -> some View {
        onOpenURL { url in
            openAddress(url, pasteBox: pasteBox, saved: saved)
        }
        .task {
            // A UI test's own hand-over relaunches the boppin app: a Screens run's test opens a Claimed link warm by
            // launching with it in `BOPPIN_OPENS_LATER`, which the running app opens 3 s after launch.
            guard BuildSettings.main.screensRun,
                let later = ProcessInfo.processInfo.environment["BOPPIN_OPENS_LATER"].flatMap(URL.init(string:))
            else { return }
            try? await Task.sleep(for: .seconds(3))
            guard !Task.isCancelled else { return }
            openAddress(later, pasteBox: pasteBox, saved: saved)
        }
    }

    /// For the view inside the NavigationStack: `presented`'s screen, which the Paste screen pushes and closes as the
    /// box's Claimed link comes and goes, `fadingOut` with Reduce Motion before a refusal closes it. Back closes it too.
    func showsClaimedLinks(_ box: PasteBox, presented: Binding<ClaimedLinkOpening?>, fadingOut: Bool) -> some View {
        let shown = presented.wrappedValue
        return navigationDestination(
            isPresented: Binding(
                get: { shown != nil },
                set: { open in
                    // A stack an arrival replaced may report its screen gone while a newer link's is pushed.
                    guard !open, let shown, presented.wrappedValue === shown else { return }
                    presented.wrappedValue = nil
                    box.closedClaimedLink(shown)
                })
        ) {
            if let shown {
                // A second Claimed link while one shows starts afresh.
                ClaimedLinkScreen(opening: shown)
                    .opacity(fadingOut ? 0 : 1)
                    .id(ObjectIdentifier(shown))
            }
        }
    }
}

@MainActor private func openAddress(_ url: URL, pasteBox: PasteBox, saved: SavedMusicApp) {
    if let address = PasteAddress(url) {
        Task { await pasteBox.arrived(address.text) }
        return
    }
    guard let link = ClaimedLink(url) else { return }
    let opening = ClaimedLinkOpening(
        link,
        savedMusicApp: saved.musicApp,
        api: BoppinAPI(base: BuildSettings.main.apiBase),
        isAway: { UIApplication.shared.applicationState == .background },
        // Its music app when that claims the address, else the browser: no check for the music app first.
        openMusicApp: { UIApplication.shared.open(BuildSettings.main.musicAppLink($0)) }
    )
    Task { await pasteBox.open(opening) }
}

/// A Claimed link opened for a Receiver. While the bop is read, the first screen's record waits alone above the
/// navigation where this screen's sleeve will be (`PasteScreen`). Then the Receiver's Bop page grows around it in this
/// screen, and stays in boppin after Auto-open. A refusal shows on the first screen.
struct ClaimedLinkScreen: View {
    let opening: ClaimedLinkOpening

    var body: some View {
        Group {
            if let page = opening.state.bopPage {
                BopPage(liveBop: page, maker: false, landing: true)
            } else {
                Reading()
            }
        }
        .navigationBarTitleDisplayMode(.inline)
    }
}

/// Laid out as the Bop page it becomes, its sleeve's place left empty for the record that waits above the navigation.
/// "Opening in …" is never drawn (#358): VoiceOver is told the wait's words by the first screen (`PasteBox.told`).
private struct Reading: View {
    var body: some View {
        ScrollView {
            Color.clear
                .aspectRatio(1, contentMode: .fit)
                .containerRelativeFrame(.horizontal) { width, _ in
                    CGFloat(PasteScreenLayout.sleeveSide(width: Double(width)))
                }
                .padding(.horizontal, 20)
                .padding(.top, 28)
                .frame(maxWidth: 468)
                .frame(maxWidth: .infinity)
        }
        .scrollDisabled(true)
        .background { PaperGrain().ignoresSafeArea() }
    }
}
