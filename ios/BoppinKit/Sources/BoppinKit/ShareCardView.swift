#if canImport(UIKit)
import SwiftUI
import UIKit

/// Whether the Share card is up, with the dimming behind it: it slides in and fades in when the Share entry appears,
/// and away before the Second share sheet rises or the Share entry ends.
@MainActor @Observable
public final class ShareCardStage {
    public var up: Bool

    public init(up: Bool = false) {
        self.up = up
    }

    /// How long the card takes to slide away and the dimming to go: what is presented or ended after it waits this
    /// long, so the card never vanishes in one frame.
    public nonisolated static let leaving = Duration.milliseconds(300)
}

/// The Share card over a quarter black, at the bottom of the screen; the music app's share sheet stays readable
/// under it. It leaves by its ✕ or Close, a tap beside it or a drag down, each calling `leave`. Here, not in the Share
/// entry, so the boppin app can show it in a Screens run, with no share sheet.
public struct ShareCardView: View {
    let card: ShareCard
    let stage: ShareCardStage
    let tryAgain: () -> Void
    let leave: () -> Void
    @State private var dragged: CGFloat = 0

    /// How far a drag down takes the card before letting go leaves it.
    private static let dragToLeave: CGFloat = 60

    public init(card: ShareCard, stage: ShareCardStage, tryAgain: @escaping () -> Void, leave: @escaping () -> Void) {
        self.card = card
        self.stage = stage
        self.tryAgain = tryAgain
        self.leave = leave
    }

    public var body: some View {
        ZStack(alignment: .bottom) {
            Color.black.opacity(stage.up ? 0.25 : 0)
                .ignoresSafeArea()
                .contentShape(Rectangle())
                .onTapGesture(perform: leave)
                .accessibilityHidden(true)
            if stage.up {
                fitted
                    .frame(maxWidth: 520)
                    .padding(.horizontal, 10)
                    .padding(.bottom, 10)
                    .offset(y: max(0, dragged))
                    .gesture(
                        DragGesture()
                            .onChanged { dragged = $0.translation.height }
                            .onEnded { drag in
                                if drag.translation.height > Self.dragToLeave {
                                    leave()
                                } else {
                                    withAnimation(.easeOut(duration: 0.2)) { dragged = 0 }
                                }
                            }
                    )
                    .ignoresSafeArea(edges: .bottom)
                    .transition(.move(edge: .bottom))
                    .accessibilityAddTraits(.isModal)
            }
        }
        .animation(.easeOut(duration: 0.25), value: stage.up)
    }

    /// The card as tall as its text, scrolling only when the largest text sizes make it taller than the screen.
    private var fitted: some View {
        ViewThatFits(in: .vertical) {
            Card(card: card, tryAgain: tryAgain, close: leave)
            ScrollView {
                Card(card: card, tryAgain: tryAgain, close: leave)
            }
            .scrollBounceBehavior(.basedOnSize)
            .clipShape(RoundedRectangle(cornerRadius: Card.corner))
        }
    }
}

/// The small card itself, as the throwaway build for #242 drew it, picked from #236's mockups.
private struct Card: View {
    let card: ShareCard
    let tryAgain: () -> Void
    let close: () -> Void

    static let corner: CGFloat = 38

    var body: some View {
        Group {
            switch card.state {
            case .bopping, .takingAWhile, .handingOver:
                Waiting(takingAWhile: card.state == .takingAWhile, close: close)
            case .refused(let refusal):
                RefusedOnTheCard(said: ShareCard.says(refusal), canTryAgain: card.canTryAgain, tryAgain: tryAgain, close: close)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Self.background, in: RoundedRectangle(cornerRadius: Self.corner))
        .shadow(color: .black.opacity(0.2), radius: 20, y: 10)
    }

    /// In dark mode the system's raised background, as the sheets around it have, so the card stands off the dimmed
    /// share sheet under it rather than being a black hole in it.
    private static let background = Color(uiColor: UIColor { traits in
        UIColor.systemBackground.resolvedColor(with: traits.modifyingTraits { $0.userInterfaceLevel = .elevated })
    })
}

private struct Waiting: View {
    let takingAWhile: Bool
    let close: () -> Void

    var body: some View {
        HStack(spacing: 16) {
            TurningRecord(playing: true)
                .frame(width: 56, height: 56)
            VStack(alignment: .leading, spacing: 4) {
                Text(Texts.pasteBoxBopping)
                    .scaledFont(size: 17, weight: .semibold, relativeTo: .body)
                    .foregroundStyle(.muted)
                    .accessibilityAddTraits(.updatesFrequently)
                if takingAWhile {
                    Text(Texts.takingAWhile)
                        .scaledFont(size: 15, relativeTo: .subheadline)
                        .foregroundStyle(.muted)
                        .fixedSize(horizontal: false, vertical: true)
                        .onAppear { AccessibilityNotification.Announcement(String(localized: Texts.takingAWhile)).post() }
                }
            }
            Spacer(minLength: 0)
            Button(action: close) {
                Image(systemName: "xmark")
                    .scaledFont(size: 14, weight: .bold, relativeTo: .body)
                    .foregroundStyle(.primary)
                    .frame(minWidth: 44, minHeight: 44)
                    .background(Color.primary.opacity(0.08), in: Circle())
            }
            .accessibilityLabel(Text(Texts.close))
        }
        .padding(EdgeInsets(top: 20, leading: 22, bottom: 20, trailing: 20))
    }
}

/// A refusal's own text without its hint, no record; Try again beside Close where trying again can help.
private struct RefusedOnTheCard: View {
    let said: String
    let canTryAgain: Bool
    let tryAgain: () -> Void
    let close: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            Text(said)
                .scaledFont(size: 17, relativeTo: .body)
                .fixedSize(horizontal: false, vertical: true)
                .onAppear { AccessibilityNotification.Announcement(said).post() }
            HStack(spacing: 10) {
                if canTryAgain {
                    Button(action: tryAgain) {
                        Text(Texts.tryAgain)
                            .scaledFont(size: 15, weight: .medium, relativeTo: .subheadline)
                            .frame(maxWidth: .infinity, minHeight: 48)
                            .foregroundStyle(Color(uiColor: .systemBackground))
                            .background(Color.primary, in: RoundedRectangle(cornerRadius: 12))
                    }
                }
                Button(action: close) {
                    Text(Texts.close)
                        .scaledFont(size: 15, weight: .medium, relativeTo: .subheadline)
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color.primary.opacity(0.28)))
                }
                .foregroundStyle(.primary)
            }
        }
        .padding(EdgeInsets(top: 26, leading: 22, bottom: 22, trailing: 22))
    }
}
#endif
