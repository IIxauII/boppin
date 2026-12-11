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

/// Here, not in the Share entry, so the boppin app can show it in a Screens run, with no share sheet.
public struct ShareCardView: View {
    let shows: Shows
    let stage: ShareCardStage
    let leave: () -> Void
    @State private var dragged: CGFloat = 0
    @State private var announced = 0

    private static let dragToLeave: CGFloat = 60

    /// The Share entry's and Share boppin link's card, while the bop is made or to say why it can't be.
    public init(card: ShareCard, stage: ShareCardStage, tryAgain: @escaping () -> Void, leave: @escaping () -> Void) {
        shows = .sharing(card, tryAgain: tryAgain)
        self.stage = stage
        self.leave = leave
    }

    /// Open in boppin's card, shown only when iOS didn't open the boppin app: "Something went wrong" with Close alone.
    public init(didNotOpen stage: ShareCardStage, leave: @escaping () -> Void) {
        shows = .didNotOpen
        self.stage = stage
        self.leave = leave
    }

    enum Shows {
        case sharing(ShareCard, tryAgain: () -> Void)
        case didNotOpen
    }

    public var body: some View {
        ZStack(alignment: .bottom) {
            Color.black.opacity(stage.up ? 0.25 : 0)
                .ignoresSafeArea()
                .contentShape(Rectangle())
                .onTapGesture(perform: leave)
                // Clear while the card is down, as Open in boppin's is while iOS is asked: a tap on what looks like
                // the share sheet would end the entry without a word.
                .allowsHitTesting(stage.up)
                .accessibilityHidden(true)
            if stage.up {
                fitted
                    .frame(maxWidth: 520)
                    .padding(.horizontal, 10)
                    .padding(.bottom, 10)
                    .ignoresSafeArea(edges: .bottom)
                    .transition(.move(edge: .bottom))
                    .accessibilityAddTraits(.isModal)
            }
        }
        .animation(.easeOut(duration: 0.25), value: stage.up)
        .onAppear(perform: announce)
        .onChange(of: stage.up, announce)
        .onChange(of: told, announce)
    }

    private var card: ShareCard? {
        if case .sharing(let card, _) = shows { card } else { nil }
    }

    private var told: [PasteBox.Told] {
        card?.told ?? []
    }

    /// The wait's words, which the card never shows, told as they come, once the card is up: before, they would be
    /// read over the share sheet it opens from. A wait that ended before then is told nothing: its refusal says itself
    /// as it shows, and "bopping" would talk over it.
    private func announce() {
        guard stage.up else { return }
        if card?.state == .bopping {
            for told in told.dropFirst(announced) {
                AccessibilityNotification.Announcement(Texts.spoken(told)).post()
            }
        }
        announced = told.count
    }

    /// Only the card that fits is dragged down to leave: on the one that scrolls, at the largest text sizes, a finger
    /// moving down scrolls back up, and would close it.
    private var fitted: some View {
        ViewThatFits(in: .vertical) {
            Card(shows: shows, close: leave)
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
            ScrollView {
                Card(shows: shows, close: leave)
            }
            .scrollBounceBehavior(.basedOnSize)
            .clipShape(RoundedRectangle(cornerRadius: Card.corner))
        }
    }
}

/// The small card itself, as the throwaway build for #242 drew it, picked from #236's mockups.
private struct Card: View {
    let shows: ShareCardView.Shows
    let close: () -> Void

    static let corner: CGFloat = 38

    var body: some View {
        Group {
            switch shows {
            case .sharing(let card, let tryAgain):
                if let said = card.words() {
                    RefusedOnTheCard(said: said, canTryAgain: card.canTryAgain, tryAgain: tryAgain, close: close)
                } else {
                    Waiting(close: close)
                }
            case .didNotOpen:
                RefusedOnTheCard(said: String(localized: Texts.failedTitle), canTryAgain: false, tryAgain: {}, close: close)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        // The shadow on the shape alone: on the whole card SwiftUI casts it behind every word and button too,
        // and that haze fails the audit's contrast check.
        .background {
            RoundedRectangle(cornerRadius: Self.corner)
                .fill(Self.background)
                .shadow(color: .black.opacity(0.2), radius: 20, y: 10)
        }
    }

    /// In dark mode the grey a raised sheet has, so the card stands off the dimmed share sheet under it rather than
    /// being a black hole in it.
    private static let background = Color(uiColor: UIColor { traits in
        (traits.userInterfaceStyle == .dark ? UIColor.secondarySystemBackground : UIColor.systemBackground).resolvedColor(with: traits)
    })
}

private struct Waiting: View {
    let close: () -> Void

    var body: some View {
        HStack {
            TurningRecord(playing: false, waiting: true)
                .frame(width: 56, height: 56)
            Spacer(minLength: 0)
            closeButton
        }
        .padding(EdgeInsets(top: 20, leading: 22, bottom: 20, trailing: 20))
    }

    private var closeButton: some View {
        Button(action: close) {
            Image(systemName: "xmark")
                .scaledFont(size: 14, weight: .bold, relativeTo: .body)
                .foregroundStyle(.primary)
                .frame(minWidth: 44, minHeight: 44)
                .background(Color.primary.opacity(0.08), in: Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(Texts.close))
        // What tells a UI test the card is waiting: its label, Close, is also the refused card's Close and the share
        // sheet's own ✕.
        .accessibilityIdentifier("share-card-waiting-close")
    }
}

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
