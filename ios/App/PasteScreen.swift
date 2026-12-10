import BoppinKit
import SwiftUI

// PROTOTYPE for #262, never merged: the layout picked in #250, the wait picked in #251, the refusal picked in
// #260 and no words during the wait as picked in #261.

/// The first screen: the Paste box rests at the bottom across the record's lower edge and rides the keyboard, the
/// Suggestions open above it, and the wordmark shrinks into the top row while the keyboard is up or a paste
/// converts. The record turns in the place of the Bop page's sleeve as the wait.
struct PasteScreen: View {
    @Bindable var box: PasteBox
    @Binding var claimed: ClaimedLinkOpening?
    @State private var glide = Glide.still(Place())
    @State private var placed = false
    @State private var turntable = Turntable()
    /// The Suggestion a pick converts: the box holds its song, and the record's label is its cover.
    @State private var picked: Suggestion?
    @FocusState private var focused: Bool
    @Environment(RecordFlight.self) private var flight
    @Environment(CoverArt.self) private var covers
    @Environment(\.accessibilityReduceMotion) private var systemReduceMotion

    private var reduceMotion: Bool { PrototypeMotion.reduces(systemReduceMotion) }
    private var compact: Bool { focused || box.state == .bopping || box.state.made != nil }

    var body: some View {
        NavigationStack {
            ZStack {
                GeometryReader { geometry in
                    let layout = ScreenLayout(reader: geometry.frame(in: .global))
                    // Overlays, so the record, wider than the screen, never widens the column.
                    Color.clear
                        .overlay(alignment: .topLeading) { record(layout) }
                        .overlay(alignment: .topLeading) { wordmark(layout) }
                        .onAppear { appeared(layout) }
                        .onChange(of: box.state) { old, new in stateChanged(from: old, to: new, layout) }
                        .onChange(of: claimed.map { ObjectIdentifier($0) }) { _, opening in
                            if opening != nil { claimedLinkOpened(layout) }
                        }
                }
                // The keyboard covers the record rather than moving it.
                .ignoresSafeArea(.keyboard)

                // Not ignoring the keyboard: the system lifts the box with it.
                VStack(spacing: 8) {
                    Spacer(minLength: 0)
                    if let refusal = box.state.refusal {
                        RefusalNote(refusal: refusal, canTryAgain: box.canTryAgain) {
                            Task { await box.tryAgain() }
                        }
                    } else if box.panel != .none {
                        SuggestionsPanel(panel: box.panel) { link, song in
                            picked = song
                            covers.load(song?.cover)
                            Task { await box.pick(link) }
                        }
                        .layoutPriority(1)
                    }
                    PasteField(box: box, focused: $focused, picked: picked.map { "\($0.title) · \($0.artist)" })
                }
                .padding(.horizontal, 20)
                // The top row's height: the gear, and the wordmark beside it while the keyboard is up.
                .padding(.top, 56)
                .padding(.bottom, focused ? 8 : 12)
                .frame(maxWidth: 600)
            }
            // Over the corner, not in a toolbar: a toolbar gives the screen a navigation bar.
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
            .navigationDestination(isPresented: Prototype.crossFadePush ? Binding.constant(false) : makerLanded) {
                LandedBopPage(box: box, reduceMotion: reduceMotion)
            }
            .modifier(CrossFadePush(shown: Prototype.crossFadePush ? makerLanded : Binding.constant(false)) {
                LandedBopPage(box: box, reduceMotion: reduceMotion)
            })
            .showsClaimedLinks($claimed)
        }
    }

    private var makerLanded: Binding<Bool> {
        Binding(
            get: { box.state.made != nil },
            set: { if !$0 { box.leftBopPage() } }
        )
    }

    private func record(_ layout: ScreenLayout) -> some View {
        TimelineView(.animation) { timeline in
            let place = glide.place(at: timeline.date)
            // Back at rest under the Bop page it is the plain record again.
            TurningRecord(playing: box.state == .bopping, label: box.state.made == nil ? covers.image(picked?.cover) : nil, turntable: turntable)
                .frame(width: place.d, height: place.d)
                .offset(x: place.x, y: place.y - layout.origin)
                // Out of sight while the record above the navigation flies: it is back at its rest by then.
                .opacity(placed && flight.kind == nil ? glide.opacity(at: timeline.date) : 0)
        }
    }

    /// 220 pt wide at 168 pt down an iPhone 17 at rest, as today; 110 pt wide beside the gear otherwise.
    private func wordmark(_ layout: ScreenLayout) -> some View {
        Image("Wordmark")
            .resizable()
            .scaledToFit()
            .frame(width: compact ? 110 : 220)
            .foregroundStyle(.primary)
            .accessibilityLabel(Boppin.name)
            .accessibilityAddTraits(.isHeader)
            .position(x: layout.size.width / 2, y: compact ? 22 : 142)
            .animation(reduceMotion ? nil : .timingCurve(0.2, 0.8, 0.2, 1, duration: 0.45), value: compact)
    }

    /// Slides in from the right as on boppin.de, except in a Screens run and for Reduce Motion.
    private func appeared(_ layout: ScreenLayout) {
        guard !placed else { return }
        placed = true
        Prototype.watchTheMainThread()
        let rest = layout.rest
        if reduceMotion || BuildSettings.main.screensRun {
            glide = .still(rest)
        } else {
            glide = Glide(from: Place(x: layout.size.width, y: rest.y, d: rest.d), to: rest, start: Date().addingTimeInterval(0.1), duration: 1)
        }
        Prototype.note("the record rests at \(rest.said) on a screen of \(layout.size.debugDescription), safe area \(layout.top) and \(layout.bottom)")
    }

    private func stateChanged(from old: PasteBox.State, to new: PasteBox.State, _ layout: ScreenLayout) {
        let now = Date()
        switch new {
        case .bopping:
            focused = false
            Prototype.slowTheWindow()
            move(to: ScreenLayout.fullyIn(layout.sleeve), at: now)
            // #261: the wait is told to a screen reader alone.
            AccessibilityNotification.Announcement(String(localized: Texts.pasteBoxBopping)).post()
        case .refused:
            picked = nil
            move(to: layout.rest, at: now)
        case .made(let bop, _):
            covers.load(bop.cover)
            if reduceMotion {
                // It stays where it waited until the push has covered it, and is at its rest after. On a runner the
                // push shows up to 1.2 s after the bop landed.
                glide = Glide(from: glide.place(at: now), to: layout.rest, start: now.addingTimeInterval(2), duration: 0)
            } else {
                // The record above the navigation takes over where this one is; this one is back at its rest, out
                // of sight while that one flies, for a back swipe to find.
                flight.land(from: glide.place(at: now), taking: turntable, sleeve: layout.sleeve, cover: picked?.cover ?? bop.cover)
                glide = .still(layout.rest)
            }
        case .ready:
            picked = nil
            if old == .bopping { move(to: layout.rest, at: now) }
        }
    }

    /// From wherever the record is: a refusal 0.3 s into the rise turns it round there.
    private func move(to place: Place, at now: Date) {
        glide = Glide(kind: reduceMotion ? .fade : .move, from: glide.place(at: now), to: place, start: now, duration: 0.65 * Prototype.slow)
    }

    private func claimedLinkOpened(_ layout: ScreenLayout) {
        let now = Date()
        // Under a Bop page the record isn't in sight, and a screen that is there with no push has its own in place.
        // On a cold start it rises from wherever its slide in has it.
        guard !reduceMotion, box.state.made == nil, placed, !Prototype.claimsPlainly else {
            Prototype.note("a Claimed link opened with no record to rise: \(now.timeIntervalSince(Prototype.launched)) s after launch")
            return
        }
        Prototype.slowTheWindow()
        flight.rise(from: glide.place(at: now), taking: turntable, sleeve: layout.sleeve)
        glide = .still(layout.rest)
    }
}

/// PROTOTYPE #262: the Maker's Bop page as a destination of its own, so a transition can sit on it outside any `if`.
private struct LandedBopPage: View {
    let box: PasteBox
    let reduceMotion: Bool

    var body: some View {
        if case .made(let bop, let looking) = box.state {
            BopPage(bop: bop, looking: looking, maker: true, arrival: reduceMotion ? .plain : .afterFlight)
        }
    }
}

/// boppin.de's `.field`. While a paste converts it holds what was pasted, or the picked song, greyed.
private struct PasteField: View {
    @Bindable var box: PasteBox
    var focused: FocusState<Bool>.Binding
    let picked: String?

    var body: some View {
        let waiting = box.state == .bopping || box.state.made != nil
        TextField(String(localized: Texts.pasteBoxPlaceholder), text: $box.text)
            .scaledFont(size: 17, relativeTo: .body)
            .accessibilityIdentifier("paste-box")
            .foregroundStyle(waiting ? Color.muted : Color.primary)
            .opacity(waiting && picked != nil ? 0 : 1)
            .overlay(alignment: .leading) {
                if waiting, let picked {
                    Text(picked)
                        .scaledFont(size: 17, relativeTo: .body)
                        .foregroundStyle(.muted)
                        .lineLimit(1)
                }
            }
            // A Screens run hides the cursor: its blink caught at a different moment fails the comparison.
            .tint(BuildSettings.main.screensRun ? .clear : nil)
            .frame(minHeight: 52)
            .padding(.horizontal, 14)
            .focused(focused)
            .disabled(waiting)
            .autocorrectionDisabled()
            .textInputAutocapitalization(.never)
            .submitLabel(.go)
            .onSubmit { Task { await box.submit() } }
            .onChange(of: box.text) { old, new in
                Task { await box.changed(from: old, to: new) }
            }
            .padding(6)
            // Opaque, as boppin.de's `--fill-solid`, so the black record never shows through under the text.
            .background(RoundedRectangle(cornerRadius: 16).fill(Color.primary.opacity(0.04)).background(Color(uiColor: .systemBackground), in: RoundedRectangle(cornerRadius: 16)))
            .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(Color.primary.opacity(0.12)))
    }
}

/// boppin.de's `.error`, above the box where the Suggestions show, with Try again only where trying again can help.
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
        .transition(.opacity)
        .onAppear { AccessibilityNotification.Announcement(said).post() }
    }
}
