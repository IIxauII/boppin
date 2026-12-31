#if canImport(UIKit)
import SwiftUI
import UIKit

@MainActor @Observable
public final class ShareCardStage {
    public var up: Bool
    /// iOS didn't open what the entry asked it to, which the card then says in place of anything else.
    var didNotOpen = false

    public init(up: Bool = false) {
        self.up = up
    }

    /// Just over the card's 0.25 s animation, so it never vanishes in one frame.
    public nonisolated static let leaving = Duration.milliseconds(300)
}

public struct ShareCardView: View {
    private let card: (any OnTheShareCard)?
    private let tryAgain: () -> Void
    private let stage: ShareCardStage
    private let leave: () -> Void
    @State private var dragged: CGFloat = 0
    @State private var announced = 0

    private static let dragToLeave: CGFloat = 60

    public init(
        card: any OnTheShareCard, stage: ShareCardStage, tryAgain: @escaping () -> Void, leave: @escaping () -> Void
    ) {
        self.card = card
        self.tryAgain = tryAgain
        self.stage = stage
        self.leave = leave
    }

    public init(didNotOpen stage: ShareCardStage, leave: @escaping () -> Void) {
        card = nil
        tryAgain = {}
        self.stage = stage
        self.leave = leave
    }

    enum Shows {
        case sharing(any OnTheShareCard, tryAgain: () -> Void)
        case didNotOpen
    }

    private var shows: Shows {
        if let card, !stage.didNotOpen { .sharing(card, tryAgain: tryAgain) } else { .didNotOpen }
    }

    public var body: some View {
        ZStack(alignment: .bottom) {
            Look.Colours.scrim.opacity(stage.up ? 1 : 0)
                .ignoresSafeArea()
                .contentShape(Rectangle())
                .onTapGesture(perform: leave)
                // While the card is down, a tap on what looks like the share sheet would end the entry without a word.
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

    private var told: [PasteBox.Told] {
        card?.told ?? []
    }

    private func announce() {
        // Before the card is up, the words would be read over the share sheet it opens from.
        guard stage.up else { return }
        let new = told.dropFirst(announced)
        announced = told.count
        if card?.refusal == nil {
            for told in new {
                AccessibilityNotification.Announcement(Texts.spoken(told)).post()
            }
        } else if let ended = new.last {
            // Only how it ended: "bopping" would talk over it.
            AccessibilityNotification.Announcement(Texts.spoken(ended)).post()
        }
    }

    /// The card that scrolls can't be dragged to leave: a finger moving down to scroll back up would close it.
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

private struct Card: View {
    let shows: ShareCardView.Shows
    let close: () -> Void
    @Environment(\.locale) private var locale

    static let corner = Look.Measures.shareCardCorner

    var body: some View {
        Group {
            switch shows {
            case .sharing(let card, let tryAgain):
                if card.refusal != nil {
                    RefusedOnTheCard(
                        said: card.words(locale: locale), canTryAgain: card.canTryAgain, tryAgain: tryAgain,
                        close: close)
                } else {
                    Waiting(close: close)
                }
            case .didNotOpen:
                RefusedOnTheCard(
                    said: Texts.localized(Texts.failedTitle, locale: locale), canTryAgain: false, tryAgain: {},
                    close: close, announced: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        // On the whole card SwiftUI casts the shadow behind every word and button too, and that haze fails the
        // accessibility audit's contrast check.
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
        // For UI tests: the label Close is also the refused card's and the share sheet's own ✕.
        .accessibilityIdentifier("share-card-waiting-close")
    }
}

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
