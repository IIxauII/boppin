#if canImport(UIKit)
import SwiftUI
import UIKit

/// What the Share entry shows under the Second share sheet: the record turning and "bopping" while the bop is made,
/// saying so once the music app takes a while; or why it wasn't made, with Try again where that can help. Close
/// always. Here, not in the Share entry, so the boppin app can show it in a Screens run, with no share sheet.
public struct ShareScreen: View {
    let entry: ShareEntry
    let tryAgain: () -> Void
    let close: () -> Void

    public init(entry: ShareEntry, tryAgain: @escaping () -> Void, close: @escaping () -> Void) {
        self.entry = entry
        self.tryAgain = tryAgain
        self.close = close
    }

    public var body: some View {
        GeometryReader { geometry in
            // Scrolls only when the largest text sizes push it past the sheet.
            ScrollView {
                VStack(spacing: 24) {
                    switch entry.state {
                    case .bopping, .takingAWhile, .handingOver:
                        Waiting(takingAWhile: entry.state == .takingAWhile)
                    case .refused(let refusal):
                        Refused(refusal: refusal, canTryAgain: entry.canTryAgain, tryAgain: tryAgain)
                    }
                    Button(action: close) {
                        Text(Texts.close)
                            .scaledFont(size: 15, weight: .medium, relativeTo: .subheadline)
                            .padding(.horizontal, 20)
                            .frame(minHeight: 48)
                            .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color.primary.opacity(0.28)))
                    }
                    .foregroundStyle(.primary)
                }
                .padding(24)
                .frame(maxWidth: .infinity, minHeight: geometry.size.height)
            }
            .scrollBounceBehavior(.basedOnSize)
        }
        .background(Color(uiColor: .systemBackground))
    }
}

private struct Waiting: View {
    let takingAWhile: Bool

    var body: some View {
        TurningRecord(playing: true)
            .frame(width: 120, height: 120)
        VStack(spacing: 8) {
            Text(Texts.pasteBoxBopping)
                .scaledFont(size: 17, weight: .semibold, relativeTo: .body)
                .foregroundStyle(.muted)
                .accessibilityAddTraits(.updatesFrequently)
            if takingAWhile {
                Text(Texts.takingAWhile)
                    .scaledFont(size: 15, relativeTo: .subheadline)
                    .foregroundStyle(.muted)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .onAppear { AccessibilityNotification.Announcement(String(localized: Texts.takingAWhile)).post() }
            }
        }
    }
}

private struct Refused: View {
    let refusal: Refusal
    let canTryAgain: Bool
    let tryAgain: () -> Void

    var body: some View {
        let said = ShareEntry.says(refusal)
        Text(said)
            .scaledFont(size: 17, relativeTo: .body)
            .multilineTextAlignment(.center)
            .fixedSize(horizontal: false, vertical: true)
            .onAppear { AccessibilityNotification.Announcement(said).post() }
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
}
#endif
