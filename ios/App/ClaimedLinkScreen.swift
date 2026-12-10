import BoppinKit
import SwiftUI
import UIKit

extension View {
    /// Takes a Claimed link, through Associated Domains (`App/Boppin.entitlements`) or handed over by a UI test, and
    /// shows it over whatever the navigation stack shows; back leads to the Paste screen.
    func opensClaimedLinks(_ claimed: Binding<ClaimedLinkOpening?>, saved: SavedMusicApp) -> some View {
        onOpenURL { url in
            openClaimedLink(url, claimed, saved: saved)
        }
        // PROTOTYPE #262: a Claimed link the running app opens by itself, for a UI test to film.
        .task {
            guard let url = Prototype.claims else { return }
            if Prototype.claimsOnGo {
                let wait = BuildSettings.main.apiBase.appending(path: "prototype").appending(queryItems: [URLQueryItem(name: "wait", value: "claim")])
                _ = try? await URLSession.shared.data(from: wait)
            } else {
                try? await Task.sleep(for: .seconds(Prototype.claimsAfter))
            }
            Prototype.note("opening \(url.absoluteString) as a Claimed link")
            var transaction = Transaction()
            transaction.disablesAnimations = Prototype.claimsPlainly
            withTransaction(transaction) {
                openClaimedLink(url, claimed, saved: saved)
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

@MainActor private func openClaimedLink(_ url: URL, _ claimed: Binding<ClaimedLinkOpening?>, saved: SavedMusicApp) {
    guard let link = ClaimedLink(url) else { return }
    claimed.wrappedValue = ClaimedLinkOpening(link, savedMusicApp: saved.musicApp, api: BoppinAPI(base: BuildSettings.main.apiBase)) { realLink in
        // Its music app when that claims the address, else the browser: no check for the music app first.
        UIApplication.shared.open(BuildSettings.main.musicAppLink(realLink))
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
                // PROTOTYPE #262: the page grows around the record that waited in its sleeve's place.
                BopPage(liveBop: page, maker: false, arrival: .grows)
            }
        }
        .navigationBarTitleDisplayMode(.inline)
        .task { await opening.open() }
    }
}

/// PROTOTYPE #262, as picked in #252: laid out as the Bop page it becomes, with the record where that page's sleeve
/// will be and "Opening in …" where its title will come. The record above the navigation rises to here over the
/// push; on a cold start this screen's own record is here from the start.
private struct Reading: View {
    let musicApp: String?
    @Environment(RecordFlight.self) private var flight

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                GeometryReader { geometry in
                    let side = geometry.size.width
                    let record = side * 0.94
                    ZStack(alignment: .topLeading) {
                        Color.clear
                            .frame(width: side, height: side)
                            .background { SleeveProbe(flight: flight) }
                        if flight.kind != .claimed {
                            TurningRecord(playing: true, turntable: flight.turntable)
                                .frame(width: record, height: record)
                                .offset(x: side * 0.03, y: side * 0.03)
                        }
                    }
                    .offset(x: -side * 0.1)
                }
                .aspectRatio(1, contentMode: .fit)
                .containerRelativeFrame(.horizontal) { width, _ in min(max(width - 40, 0) * 0.76, 300) }
                .padding(.bottom, 28)
                if let musicApp {
                    Text(Texts.openingIn(musicApp))
                        .scaledFont(size: 17, weight: .semibold, relativeTo: .body)
                        .foregroundStyle(.muted)
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .accessibilityAddTraits(.updatesFrequently)
                }
            }
            .padding(.horizontal, 20)
            .padding(.top, 28)
            .frame(maxWidth: 468)
            .frame(maxWidth: .infinity)
        }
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
