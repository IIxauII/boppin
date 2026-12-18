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
            Look.Colours.scrim.opacity(stage.up ? 1 : 0)
                .ignoresSafeArea()
                .contentShape(Rectangle())
                .onTapGesture(perform: leave)
                // Clear while the card is down, as Open in boppin's is while iOS is asked: a tap on what looks like
                // the share sheet would end the entry without a word.
                .allowsHitTesting(stage.up)
                .accessibilityHidden(true)
            if stage.up {
                fitted
                    .frame(maxWidth: Look.Measures.shareCardMost)
                    .padding(.horizontal, Look.Measures.shareCardMargin)
                    .padding(.bottom, Look.Measures.shareCardMargin)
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
    /// read over the share sheet it opens from. Once the wait has ended only how it ended is told, its refusal's reason
    /// or Try again: "bopping" would talk over it.
    private func announce() {
        guard stage.up else { return }
        let new = told.dropFirst(announced)
        announced = told.count
        if card?.state == .bopping {
            for told in new {
                AccessibilityNotification.Announcement(Texts.spoken(told)).post()
            }
        } else if let ended = new.last {
            AccessibilityNotification.Announcement(Texts.spoken(ended)).post()
        }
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

    static let corner = Look.Measures.shareCardCorner

    var body: some View {
        Group {
            switch shows {
            case .sharing(let card, let tryAgain):
                if card.state.refusal != nil {
                    RefusedOnTheCard(
                        said: card.words(), canTryAgain: card.canTryAgain, tryAgain: tryAgain, close: close)
                } else {
                    Waiting(close: close)
                }
            case .didNotOpen:
                RefusedOnTheCard(
                    said: String(localized: Texts.failedTitle), canTryAgain: false, tryAgain: {}, close: close,
                    announced: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        // The shadow on the shape alone: on the whole card SwiftUI casts it behind every word and button too,
        // and that haze fails the audit's contrast check.
        .background {
            RoundedRectangle(cornerRadius: Self.corner)
                .fill(Look.Colours.shareCardGround)
                .overlay { PaperGrain.tiles.clipShape(RoundedRectangle(cornerRadius: Self.corner)) }
                .shadow(
                    color: Look.Colours.shadow, radius: Look.Measures.shareCardShadow,
                    y: Look.Measures.shareCardShadowDrop)
        }
    }
}

private struct Waiting: View {
    let close: () -> Void

    var body: some View {
        HStack {
            TurningRecord(playing: false, waiting: true)
                .frame(width: Look.Measures.shareCardRecord, height: Look.Measures.shareCardRecord)
            Spacer(minLength: 0)
            closeButton
        }
        .padding(
            EdgeInsets(
                top: Look.Measures.shareCardPaddingTop,
                leading: Look.Measures.shareCardPaddingLeading,
                bottom: Look.Measures.shareCardPaddingBottom,
                trailing: Look.Measures.shareCardPaddingTrailing
            ))
    }

    private var closeButton: some View {
        Button(action: close) {
            Image(systemName: "xmark")
                .scaledFont(size: Look.Measures.shareCardCloseGlyph, weight: .bold, relativeTo: .body)
                .foregroundStyle(Look.Colours.fg)
                .frame(minWidth: Look.Measures.shareCardClose, minHeight: Look.Measures.shareCardClose)
                .background(Look.Colours.shareCardClose, in: Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(Texts.close))
        // What tells a UI test the card is waiting: its label, Close, is also the refused card's Close and the share
        // sheet's own ✕.
        .accessibilityIdentifier("share-card-waiting-close")
    }
}

/// A refusal's reason, if it has one: no answer shows Try again alone. A screen reader is told how the wait ended by
/// `ShareCard.told`, or the reason as it shows for Open in boppin's card.
private struct RefusedOnTheCard: View {
    let said: String?
    let canTryAgain: Bool
    let tryAgain: () -> Void
    let close: () -> Void
    var announced = false

    var body: some View {
        VStack(alignment: .leading, spacing: Look.Measures.shareCardRefusedGap) {
            if let said {
                Text(said)
                    .scaledFont(size: Look.Measures.shareCardText, relativeTo: .body)
                    .fixedSize(horizontal: false, vertical: true)
                    .onAppear { if announced { AccessibilityNotification.Announcement(said).post() } }
            }
            HStack(spacing: Look.Measures.shareCardButtonsGap) {
                if canTryAgain {
                    Button(action: tryAgain) {
                        Text(Texts.tryAgain)
                            .scaledFont(
                                size: Look.Measures.shareCardButtonText, weight: .medium, relativeTo: .subheadline
                            )
                            .frame(maxWidth: .infinity, minHeight: Look.Measures.tryAgain)
                            .foregroundStyle(Look.Colours.bg)
                            .background(Look.Colours.fg, in: RoundedRectangle(cornerRadius: Look.Measures.buttonRadius))
                    }
                }
                Button(action: close) {
                    Text(Texts.close)
                        .scaledFont(size: Look.Measures.shareCardButtonText, weight: .medium, relativeTo: .subheadline)
                        .frame(maxWidth: .infinity, minHeight: Look.Measures.tryAgain)
                        .overlay(
                            RoundedRectangle(cornerRadius: Look.Measures.buttonRadius).strokeBorder(
                                Look.Colours.shareCardCloseEdge))
                }
                .foregroundStyle(Look.Colours.fg)
            }
        }
        .padding(
            EdgeInsets(
                top: Look.Measures.shareCardRefusedPaddingTop,
                leading: Look.Measures.shareCardRefusedPadding,
                bottom: Look.Measures.shareCardRefusedPadding,
                trailing: Look.Measures.shareCardRefusedPadding
            ))
    }
}
#endif
