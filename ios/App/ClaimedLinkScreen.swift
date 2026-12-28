import BoppinKit
import SwiftUI
import UIKit

extension View {
    func opensAddresses(pasteBox: PasteBox, saved: SavedMusicApp, firstOpen: FirstOpen) -> some View {
        #if DEBUG
        onOpenURL { url in
            openAddress(url, pasteBox: pasteBox, saved: saved, firstOpen: firstOpen)
        }
        .task {
            // A UI test's own hand-over relaunches the boppin app, so the running app opens a warm link itself.
            guard BuildSettings.main.screensRun,
                let later = ProcessInfo.processInfo.environment["BOPPIN_OPENS_LATER"].flatMap(URL.init(string:))
            else { return }
            try? await Task.sleep(for: .seconds(3))
            guard !Task.isCancelled else { return }
            openAddress(later, pasteBox: pasteBox, saved: saved, firstOpen: firstOpen)
        }
        #else
        onOpenURL { url in
            openAddress(url, pasteBox: pasteBox, saved: saved, firstOpen: firstOpen)
        }
        #endif
    }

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
                ClaimedLinkScreen(opening: shown)
                    .opacity(fadingOut ? 0 : 1)
                    .id(ObjectIdentifier(shown))
            }
        }
    }
}

@MainActor private func openAddress(_ url: URL, pasteBox: PasteBox, saved: SavedMusicApp, firstOpen: FirstOpen) {
    if let address = PasteAddress(url) {
        Task { await pasteBox.arrived(address.text) }
        return
    }
    let link: ClaimedLink
    switch ReceiverAddress(url) {
    case .musicAppPicker:
        firstOpen.sentToPickAMusicApp()
        return
    case .bopPage(let id):
        link = ClaimedLink(neverAutoOpening: id)
    case nil:
        guard let claimed = ClaimedLink(url) else { return }
        link = claimed
    }
    let opening = ClaimedLinkOpening(
        link,
        savedMusicApp: saved.musicApp,
        api: BoppinAPI(base: BuildSettings.main.apiBase),
        isAway: { UIApplication.shared.applicationState == .background },
        openMusicApp: { UIApplication.shared.openMusicAppLink($0) }
    )
    Task { await pasteBox.open(opening) }
}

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

/// Empty on purpose, and laid out as the Bop page it becomes: the first screen's record waits above the navigation
/// where the sleeve will be, and only VoiceOver is told the wait's words (#358).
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
