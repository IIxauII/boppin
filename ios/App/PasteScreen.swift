import BoppinKit
import SwiftUI

/// The first screen, as boppin.de's landing page: the wordmark and the Paste box sitting on the record's top
/// edge. A paste lands the Maker on the bop's Bop page, never Auto-opened. The gear top-right opens Settings: the one
/// way there, so the Bop page stays boppin.de's.
struct PasteScreen: View {
    @Bindable var box: PasteBox
    /// A Claimed link's screen goes over whatever shows, and back leads here.
    @Binding var claimed: ClaimedLinkOpening?
    // Slides in from the right as on boppin.de, except in a Screens run.
    @State private var recordIn = BuildSettings.main.screensRun
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        NavigationStack {
            GeometryReader { geometry in
                let deck = Deck(screen: geometry.size)
                VStack(spacing: 32) {
                    Image("Wordmark")
                        .resizable()
                        .scaledToFit()
                        .frame(maxWidth: 220)
                        .foregroundStyle(.primary)
                        .accessibilityLabel(Boppin.name)
                        .accessibilityAddTraits(.isHeader)
                    VStack(spacing: 16) {
                        PasteField(box: box)
                        if let refusal = box.state.refusal {
                            RefusalNote(refusal: refusal, canTryAgain: box.canTryAgain) {
                                Task { await box.tryAgain() }
                            }
                        } else if box.panel != .none {
                            SuggestionsPanel(panel: box.panel) { link in
                                Task { await box.pick(link) }
                            }
                        }
                    }
                }
                .padding(.horizontal, 20)
                .padding(.top, deck.contentTop)
                .frame(maxWidth: 600)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                // A background, as boppin.de's fixed `.deck`, so the record, wider than the screen, never widens
                // the column.
                .background(alignment: .topLeading) {
                    TurningRecord(playing: box.state == .bopping)
                        .frame(width: deck.diameter, height: deck.diameter)
                        .offset(x: recordIn ? deck.x : geometry.size.width, y: deck.y)
                }
            }
            // The keyboard covers the record rather than moving it.
            .ignoresSafeArea(.keyboard)
            // Over the corner, not in a toolbar: a toolbar gives the screen a navigation bar, whose height pushes
            // the Paste box down and the Suggestions under the keyboard.
            .overlay(alignment: .topTrailing) {
                NavigationLink {
                    SettingsScreen()
                } label: {
                    // The back button's size and glass: `.buttonStyle(.glass)` pads it to 57 pt.
                    Image(systemName: "gearshape")
                        .font(.system(size: 20, weight: .medium))
                        .foregroundStyle(.primary)
                        .frame(width: 44, height: 44)
                        .glassEffect(.regular.interactive(), in: .circle)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text(Texts.settings))
                .accessibilityShowsLargeContentViewer()
                .padding(.trailing, 16)
            }
            .onAppear {
                withAnimation(reduceMotion ? nil : .timingCurve(0.2, 0.8, 0.2, 1, duration: 1).delay(0.1)) { recordIn = true }
            }
            .navigationDestination(isPresented: makerLanded) {
                if case .made(let bop, let looking) = box.state {
                    BopPage(bop: bop, looking: looking, maker: true)
                }
            }
            .navigationDestination(isPresented: claimedShown) {
                if let claimed {
                    // A second Claimed link while one shows starts afresh.
                    ClaimedLinkScreen(opening: claimed).id(ObjectIdentifier(claimed))
                }
            }
        }
    }

    private var claimedShown: Binding<Bool> {
        Binding(
            get: { claimed != nil },
            set: { if !$0 { claimed = nil } }
        )
    }

    private var makerLanded: Binding<Bool> {
        Binding(
            get: { box.state.made != nil },
            set: { if !$0 { box.leftBopPage() } }
        )
    }
}

/// Where boppin.de puts its record on a phone (`.deck` in ../website/src/styles.ts): under the Paste box, a third
/// of it past the right edge, its foot clear of the bottom, and the box lifted to sit on its top edge.
private struct Deck {
    let diameter: Double
    let x: Double
    let y: Double
    let contentTop: Double

    init(screen: CGSize) {
        diameter = max(280, min(screen.width * 1.3, 760, screen.height - 340))
        x = screen.width - diameter * 0.7
        y = screen.height - 64 - diameter
        contentTop = max(24, y - 170)
    }
}

/// boppin.de's `.field`: the box, with "bopping" in it while a paste converts.
private struct PasteField: View {
    @Bindable var box: PasteBox

    var body: some View {
        HStack(spacing: 8) {
            TextField(String(localized: Texts.pasteBoxPlaceholder), text: $box.text)
                .scaledFont(size: 17, relativeTo: .body)
                .accessibilityIdentifier("paste-box")
                // A Screens run hides the cursor: its blink caught at a different moment fails the comparison.
                .tint(BuildSettings.main.screensRun ? .clear : nil)
                .frame(minHeight: 52)
                .padding(.leading, 14)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .submitLabel(.go)
                .onSubmit { Task { await box.submit() } }
                .onChange(of: box.text) { old, new in
                    Task { await box.changed(from: old, to: new) }
                }
            if box.state == .bopping {
                Text(Texts.pasteBoxBopping)
                    .scaledFont(size: 16, weight: .semibold, relativeTo: .callout)
                    .foregroundStyle(.muted)
                    .padding(.trailing, 14)
                    .accessibilityAddTraits(.updatesFrequently)
            }
        }
        .padding(6)
        // Opaque, as boppin.de's `--fill-solid`, so the black record never shows through under the text.
        .background(RoundedRectangle(cornerRadius: 16).fill(Color.primary.opacity(0.04)).background(Color(uiColor: .systemBackground), in: RoundedRectangle(cornerRadius: 16)))
        .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(Color.primary.opacity(0.12)))
    }
}

/// boppin.de's `.error` under the box, with Try again only where trying again can help.
private struct RefusalNote: View {
    let refusal: Refusal
    let canTryAgain: Bool
    let tryAgain: () -> Void

    var body: some View {
        let said = Texts.says(refusal)
        VStack(spacing: 12) {
            Text(said)
                .scaledFont(size: 15, relativeTo: .subheadline)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityIdentifier("refusal")
            if canTryAgain {
                Button(action: tryAgain) {
                    Text(Texts.tryAgain)
                        .scaledFont(size: 15, weight: .medium, relativeTo: .subheadline)
                        .padding(.horizontal, 20)
                        .frame(minHeight: 48)
                        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color.primary.opacity(0.28)))
                }
                .foregroundStyle(.primary)
            }
        }
        .padding(.vertical, 12)
        .padding(.horizontal, 16)
        .frame(maxWidth: .infinity)
        .background(Color(uiColor: .systemBackground), in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color.primary))
        .onAppear { AccessibilityNotification.Announcement(said).post() }
    }
}
