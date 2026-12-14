import BoppinKit
import SwiftUI

/// The first screen: the Paste box at the bottom across the record's lower edge, in a thumb's reach, under the
/// wordmark and the Settings button. The keyboard's safe area carries the box, and the Suggestions, a Song search's
/// note or a refusal's note open above it; `PasteScreenLayout` says where each goes. A paste's wait shows no words: the
/// keyboard drops, the box rests holding the paste greyed, the wordmark shrinks into the top row, the record rises to
/// the middle of the screen and turns fast, and VoiceOver alone is told. It lands the Maker on the bop's Bop page,
/// never Auto-opened, the record handed to its sleeve (`RecordHandOver`). A Claimed link's wait is the same, under the
/// link's screen: the record rises above the push, and is handed to the Receiver's Bop page as it grows in that screen;
/// a refusal closes the screen and the record flies back. The Settings button top-right opens Settings: the one way
/// there, so the Bop page stays boppin.de's.
struct PasteScreen: View {
    @Bindable var box: PasteBox
    /// Where the record is going and since when; it slides in from the right at launch as on boppin.de.
    @State private var glide: RecordGlide?
    @State private var glideOver = true
    @State private var turntable = Turntable()
    @State private var handOver = RecordHandOver()
    @State private var covers = Covers()
    /// The Bop page has covered the first screen since the bop landed: the wordmark and the record are back at their
    /// rest under it, for Back.
    @State private var underBopPage = false
    /// The screen with no keyboard, measured by the record's layer, which the keyboard never moves.
    @State private var measuredScreen: PasteScreenLayout.Screen?
    /// The arrival Settings was opened in: outside the stack that `.id(box.arrivals)` rebuilds, so a plain flag would
    /// open Settings again over the new stack.
    @State private var settingsOpenIn: Int?
    /// The record is drawn above the navigation stack: from the start of a Claimed link's wait, its screen pushed over the
    /// first screen, until it lands or is back at its rest.
    @State private var recordAbove = false
    /// The Claimed link whose screen is pushed: the box's, or the one a refusal is closing.
    @State private var presented: ClaimedLinkOpening?
    /// With Reduce Motion a refusal fades the Claimed link's screen out, then closes it with no slide.
    @State private var fadingOut = false
    /// Counts the stacks rebuilt for a Claimed link opened over Settings, so its screen sits right over the Paste screen.
    @State private var rebuilds = 0
    @FocusState private var boxFocused: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        NavigationStack {
            ZStack {
                GeometryReader { geometry in
                    if !drawnAbove {
                        recordLayer(on: Self.wholeScreen(geometry), from: geometry.safeAreaInsets)
                    }
                }
                // An arrival rebuilds this view, which measures the same screen again while its wait's rise runs.
                .onGeometryChange(for: PasteScreenLayout.Screen.self, of: Self.wholeScreen) { screen in
                    guard screen != measuredScreen else { return }
                    let first = measuredScreen == nil
                    measuredScreen = screen
                    placeRecord(on: screen, first: first)
                }
                // The keyboard covers the record rather than moving it: the record shows blurred through its glass.
                .ignoresSafeArea(.keyboard)

                // Not ignoring the keyboard: its safe area carries the box. Read here, in the keyboard's own
                // animation, so the box moves with it.
                GeometryReader { geometry in
                    if let screen = measuredScreen {
                        let layout = PasteScreenLayout(screen: screen, bottomInset: geometry.safeAreaInsets.bottom, waiting: waitingInSight)
                        // Behind: Suggestions open above a resting box, with a hardware keyboard, cover the wordmark.
                        column(layout, screen: screen)
                            .background(alignment: .top) { topRow(layout, screen: screen, width: geometry.size.width) }
                    }
                }
            }
            .onDisappear {
                guard box.state.made != nil else { return }
                underBopPage = true
                handOver.reset()
                if let screen = measuredScreen { glide = .still(PasteScreenLayout.record(on: screen)) }
            }
            .task(id: glide) {
                guard let glide else { return }
                glideOver = glide.ended(at: .now)
                if !glideOver {
                    try? await Task.sleep(for: .seconds(max(0, glide.start.timeIntervalSinceNow) + glide.duration))
                    guard !Task.isCancelled else { return }
                    glideOver = true
                }
                // Back at its rest after a Claimed link's wait, the link's screen closed: drawn on the first screen again.
                if !claimedWaiting { recordAbove = false }
            }
            // SwiftUI gives the box its focus back on Back, the keyboard rising during the slide, and the
            // keyboard's safe area that came with it never reached the column: the box stayed behind the keyboard.
            // Dropped, it isn't given back, and the screen comes back at rest as it opened.
            .onChange(of: covered) { _, covered in
                if covered { boxFocused = false }
            }
            // The wait starts with the box back at its rest, and a refusal brings no keyboard: only a tap on the box
            // does.
            .onChange(of: box.state == .bopping) { _, waiting in
                if waiting { boxFocused = false }
            }
            .navigationDestination(isPresented: settingsOpen) { SettingsScreen() }
            .navigationDestination(isPresented: makerLanded) {
                if case .made(let bop, let looking) = box.state {
                    BopPage(bop: bop, looking: looking, maker: true, landing: true)
                }
            }
            .showsClaimedLinks(box, presented: $presented, fadingOut: fadingOut)
            // The Suggestions' covers, so a pick's is the label at once.
            .onChange(of: box.panel) { _, panel in
                if case .songs(let songs) = panel {
                    for song in songs { covers.load(song.cover) }
                }
            }
        }
        // Above the stack while a Claimed link's screen is pushed over the first screen: the record rises over the push.
        .overlay {
            if drawnAbove, let screen = measuredScreen {
                GeometryReader { _ in
                    recordLayer(on: screen, from: EdgeInsets())
                }
                .ignoresSafeArea()
                .allowsHitTesting(false)
            }
        }
        // On the stack, not its root: a pushed page reads the stack's environment.
        .environment(handOver)
        .environment(covers)
        // A new stack on each arrival closes whatever it showed, Settings and its How to share sheet or a Bop page,
        // so the arrival's Bop page sits right over the Paste screen.
        .id([box.arrivals, rebuilds])
        // Outside the stack an arrival rebuilds, which would miss the wait it starts in the same update.
        .onChange(of: box.state) { _, state in
            if state.made == nil { underBopPage = false }
            recordFollows(state)
        }
        // Outside the stack an arrival rebuilds, which would miss the "bopping" its wait starts with.
        .onChange(of: box.told) { old, new in
            for told in new.dropFirst(old.count) {
                let said = Texts.spoken(told)
                guard case .refused = told, box.refusedClaimedLink else {
                    AccessibilityNotification.Announcement(said).post()
                    continue
                }
                // VoiceOver moves to the first screen as the Claimed link's screen closes, which would cut the reason off.
                Task {
                    try? await Task.sleep(for: .seconds(0.6))
                    AccessibilityNotification.Announcement(said).post()
                }
            }
        }
        // Initially too: on a cold start the link may be opened before the first screen first shows.
        .onChange(of: claimedWaiting, initial: true) { _, waiting in
            guard waiting else { return }
            recordAbove = true
            handOver.land(turning: screensRunHoldsStill || reduceMotion ? nil : turntable)
        }
        .onChange(of: box.claimed.map(ObjectIdentifier.init), initial: true) {
            presentClaimedLink()
        }
    }

    /// The first screen's record where its glide has it, drawn in a view whose top-left corner is `origin` down and
    /// right from the screen's: an overlay, so the record, wider than the screen, never widens the column.
    private func recordLayer(on screen: PasteScreenLayout.Screen, from origin: EdgeInsets) -> some View {
        Color.clear.overlay(alignment: .topLeading) {
            TimelineView(.animation(paused: glideOver)) { timeline in
                // Paused, the timeline keeps the last date it drew, from before the glide when the main thread was
                // held all through it: the record would stay where the glide started.
                let now = glideOver ? Date.now : timeline.date
                let record = glide?.place(at: now) ?? PasteScreenLayout.record(on: screen)
                TurningRecord(playing: false, waiting: box.state == .bopping, label: covers.image(box.label), turntable: turntable)
                    .frame(width: record.diameter, height: record.diameter)
                    .offset(x: record.x - origin.leading, y: record.y - origin.top)
                    .opacity(glide?.opacity(at: now) ?? 1)
            }
        }
    }

    /// Not `box.state == .bopping` alone: a paste's wait keeps its record on the first screen.
    private var claimedWaiting: Bool {
        box.claimed != nil && box.state == .bopping
    }

    /// Landed, the record in sight is the Bop page's, from the same frame as the page.
    private var drawnAbove: Bool {
        recordAbove && !box.state.landed
    }

    /// Pushes the box's Claimed link's screen, or closes the one pushed: a refusal's slides out as it came, or with Reduce
    /// Motion fades out first and closes with no slide. Back has closed it already.
    private func presentClaimedLink() {
        if let opening = box.claimed {
            if settingsOpen.wrappedValue {
                settingsOpenIn = nil
                rebuilds += 1
            }
            fadingOut = false
            presented = opening
            return
        }
        guard let closing = presented else { return }
        guard reduceMotion, !screensRunHoldsStill else {
            presented = nil
            return
        }
        withAnimation(.easeOut(duration: RecordMotion.fade)) { fadingOut = true }
        Task {
            try? await Task.sleep(for: .seconds(RecordMotion.fade))
            guard presented === closing else { return }
            var noSlide = Transaction()
            noSlide.disablesAnimations = true
            withTransaction(noSlide) { presented = nil }
            fadingOut = false
        }
    }

    /// The box at the bottom and what opens above it, in the room under the top row, in a column as wide as a phone's.
    private func column(_ layout: PasteScreenLayout, screen: PasteScreenLayout.Screen) -> some View {
        VStack(spacing: 8) {
            Spacer(minLength: 0)
            if let refusal = box.state.refusal {
                TallScrolls {
                    RefusalNote(refusal: refusal, canTryAgain: box.canTryAgain) {
                        Task { await box.tryAgain() }
                    }
                }
                .transition(.opacity)
            } else if box.panel != .none {
                SuggestionsPanel(panel: box.panel) { link, cover in
                    covers.load(cover)
                    Task { await box.pick(link, cover: cover) }
                }
            }
            PasteField(box: box, focused: $boxFocused)
                // Never squeezed: what is above it scrolls instead.
                .fixedSize(horizontal: false, vertical: true)
                .layoutPriority(1)
                // VoiceOver reads the box, then the best match next to it.
                .accessibilitySortPriority(1)
        }
        .accessibilityElement(children: .contain)
        // The note fades in; after a Claimed link's refusal once the record flying back is out of its way.
        .animation(screensRunHoldsStill ? nil : .easeOut(duration: 0.22).delay(box.refusedClaimedLink ? 0.25 : 0), value: box.state.refusal)
        .padding(.horizontal, 20)
        .padding(.top, layout.suggestionsTop - screen.top)
        .padding(.bottom, layout.boxPadding)
        .frame(maxWidth: 600)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    /// The wordmark, at its rest above the record or small beside the Settings button, and the Settings button; both
    /// hidden with the phone on its side while the keyboard is up. Over the corner, not in a toolbar: a toolbar gives
    /// the screen a navigation bar, whose height pushes everything under it down.
    private func topRow(_ layout: PasteScreenLayout, screen: PasteScreenLayout.Screen, width: Double) -> some View {
        ZStack(alignment: .topTrailing) {
            Image("Wordmark")
                .resizable()
                .scaledToFit()
                .frame(width: layout.wordmark.width)
                .foregroundStyle(.primary)
                .accessibilityLabel(Boppin.name)
                .accessibilityAddTraits(.isHeader)
                .position(x: width / 2, y: layout.wordmarkCenter - screen.top)
                .opacity(layout.topRowShown ? 1 : 0)
                .accessibilityHidden(!layout.topRowShown)
                .animation(reduceMotion ? nil : .timingCurve(0.2, 0.8, 0.2, 1, duration: 0.45), value: layout.wordmark)
            if layout.topRowShown {
                Button {
                    settingsOpen.wrappedValue = true
                } label: {
                    // The back button's size and glass: `.buttonStyle(.glass)` pads it to 57 pt.
                    // The drawing's 24 pt box at 26 pt stands the faders about 20 pt tall in the circle.
                    Image("Faders")
                        .resizable()
                        .frame(width: 26, height: 26)
                        .foregroundStyle(.primary)
                        .frame(width: PasteScreenLayout.settingsButton, height: PasteScreenLayout.settingsButton)
                        .glassEffect(.regular.interactive(), in: .circle)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text(Texts.settings))
                .accessibilityShowsLargeContentViewer {
                    Label { Text(Texts.settings) } icon: { Image("Faders") }
                }
                .padding(.trailing, 16)
            }
        }
        // Read before the column, whose frame starts above the resting wordmark.
        .accessibilityElement(children: .contain)
        .accessibilitySortPriority(2)
    }

    /// While a wait runs, and after its landing until the Bop page has covered the first screen, the wordmark is in the
    /// top row.
    private var waitingInSight: Bool {
        box.state == .bopping || (box.state.made != nil && !underBopPage)
    }

    /// A Screens run holds whatever moves: the record is at each place at once, and nothing flies.
    private var screensRunHoldsStill: Bool {
        BuildSettings.main.screensRun
    }

    /// Where this screen's own record goes for `state`. Landed, the record in sight is the Bop page's: this one goes
    /// back to its rest under the page, for Back.
    private func firstScreenRecord(for state: PasteBox.State, on screen: PasteScreenLayout.Screen) -> PasteScreenLayout.Record {
        switch FirstScreenRecord(state, tapped: false, reduceMotion: reduceMotion).place {
        case .waiting: PasteScreenLayout.record(.waiting, on: screen)
        case .rest, .sleeve: PasteScreenLayout.record(.rest, on: screen)
        }
    }

    /// At launch the record slides in from the right, as on boppin.de, or, when the launch already waits, as for Open
    /// in boppin on a cold start, it rises from its rest. On a new size, such as the phone turned on its side, it is
    /// where the state has it at once.
    private func placeRecord(on screen: PasteScreenLayout.Screen, first: Bool) {
        let rest = PasteScreenLayout.record(.rest, on: screen)
        let place = box.state.landed && !underBopPage
            ? glide?.place(at: .now) ?? rest
            : firstScreenRecord(for: box.state, on: screen)
        guard first, !screensRunHoldsStill else {
            glide = .still(place)
            return
        }
        if place != rest {
            glide = RecordGlide.still(rest).turned(to: place, at: .now, reduceMotion: reduceMotion)
        } else if reduceMotion {
            glide = .still(rest)
        } else {
            let offScreen = PasteScreenLayout.Record(x: screen.width, y: rest.y, diameter: rest.diameter)
            glide = RecordGlide(.move, from: offScreen, to: rest, start: .now + 0.1, moving: 1)
        }
    }

    /// The record rises when a wait starts, and goes back from wherever it is when it ends in a refusal or Back. When
    /// the bop lands the Bop page comes over it where it waits, and it goes back to its rest once the page covers it
    /// (`RecordHandOver`); a Claimed link's Bop page grows around it and takes it over at once, so it rests under that
    /// page from the start.
    private func recordFollows(_ state: PasteBox.State) {
        guard let screen = measuredScreen else { return }
        let now = Date.now
        let current = glide ?? .still(PasteScreenLayout.record(.rest, on: screen))
        if state == .received {
            recordAbove = false
            covers.load(box.label)
            glide = .still(PasteScreenLayout.record(.rest, on: screen))
            return
        }
        guard state.made != nil else {
            // A Claimed link's record is handed over from the start of its wait.
            if !claimedWaiting { handOver.reset() }
            let place = firstScreenRecord(for: state, on: screen)
            glide = screensRunHoldsStill ? .still(place) : current.turned(to: place, at: now, reduceMotion: reduceMotion)
            return
        }
        covers.load(box.label)
        handOver.land(turning: screensRunHoldsStill || reduceMotion ? nil : turntable)
    }

    /// The screen, from a view that ignores the keyboard's safe area and keeps the rest.
    nonisolated private static func wholeScreen(_ geometry: GeometryProxy) -> PasteScreenLayout.Screen {
        let insets = geometry.safeAreaInsets
        return PasteScreenLayout.Screen(
            width: geometry.size.width + insets.leading + insets.trailing,
            height: geometry.size.height + insets.top + insets.bottom,
            top: insets.top,
            bottom: insets.bottom
        )
    }

    /// Settings, the Maker's Bop page or a Claimed link's screen is over the Paste screen.
    private var covered: Bool {
        settingsOpen.wrappedValue || box.state.made != nil || box.claimed != nil
    }

    private var settingsOpen: Binding<Bool> {
        Binding(
            get: { settingsOpenIn == box.arrivals },
            set: { settingsOpenIn = $0 ? box.arrivals : nil }
        )
    }

    private var makerLanded: Binding<Bool> {
        Binding(
            get: { box.state.made != nil },
            set: { if !$0 { box.leftBopPage() } }
        )
    }
}

/// boppin.de's `.field`: the box, holding a paste or a pick greyed while it waits.
private struct PasteField: View {
    @Bindable var box: PasteBox
    var focused: FocusState<Bool>.Binding

    var body: some View {
        let waiting = box.state == .bopping
        HStack(spacing: 8) {
            TextField(String(localized: Texts.pasteBoxPlaceholder), text: $box.text)
                .focused(focused)
                .disabled(waiting)
                // `.muted`, not the system's greyed text, which fails the audit's contrast check.
                .foregroundStyle(waiting ? Color.muted : Color.primary)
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
        }
        .padding(6)
        // Opaque, as boppin.de's `--fill-solid`, so the black record never shows through under the text.
        .background(RoundedRectangle(cornerRadius: 16).fill(Color.primary.opacity(0.04)).background(Color(uiColor: .systemBackground), in: RoundedRectangle(cornerRadius: 16)))
        .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(Color.primary.opacity(0.12)))
    }
}

/// boppin.de's `.error`, just above the box at its width, with Try again only where trying again can help. VoiceOver is
/// told its reason through `PasteBox.told`, and finds Try again next after it.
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
    }
}
