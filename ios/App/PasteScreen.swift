import BoppinKit
import SwiftUI

struct PasteScreen: View {
    @Bindable var box: PasteBox
    @State private var glide: RecordGlide?
    @State private var glideOver = true
    @State private var turntable = Turntable()
    @State private var handOver = RecordHandOver()
    @State private var covers = Covers()
    @State private var measuredScreen: PasteScreenLayout.Screen?
    /// The arrival Settings was opened in: a plain flag would open Settings again over the stack an arrival rebuilds.
    @State private var settingsOpenIn: Int?
    @State private var pickerOpenIn: Int?
    @State private var recordAbove = false
    @State private var presented: ClaimedLinkOpening?
    @State private var fadingOut = false
    @State private var rebuilds = 0
    @FocusState private var boxFocused: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(FirstOpen.self) private var firstOpen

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
                .ignoresSafeArea(.keyboard)

                // The keyboard's safe area is read here, in the keyboard's own animation, so the box moves with it.
                GeometryReader { geometry in
                    if let screen = measuredScreen {
                        let layout = PasteScreenLayout(
                            screen: screen, bottomInset: geometry.safeAreaInsets.bottom, waiting: box.waitingInSight)
                        // Behind: Suggestions open above a resting box, with a hardware keyboard, cover the wordmark.
                        column(layout, screen: screen)
                            .background(alignment: .top) { topRow(layout, screen: screen, width: geometry.size.width) }
                    }
                }
            }
            .background { PaperGrain().ignoresSafeArea() }
            .onDisappear {
                guard box.state.made != nil else { return }
                box.coveredByBopPage()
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
                if !claimedWaiting { recordAbove = false }
            }
            // Otherwise SwiftUI gives the box its focus back on Back, and the safe area of the keyboard rising during
            // the slide never reaches the column: the box stays behind the keyboard.
            .onChange(of: covered) { _, covered in
                if covered { boxFocused = false }
            }
            .onChange(of: box.state == .bopping) { _, waiting in
                if waiting { boxFocused = false }
            }
            .navigationDestination(isPresented: settingsOpen) { SettingsScreen() }
            .navigationDestination(isPresented: pickerOpen) { OpenLinksInScreen() }
            .navigationDestination(isPresented: makerLanded) {
                if case .made(let bop, let looking) = box.state {
                    BopPage(bop: bop, looking: looking, askedAt: box.askedAt, maker: true, landing: true)
                }
            }
            .showsClaimedLinks(box, presented: $presented, fadingOut: fadingOut)
            .onChange(of: box.panel) { _, panel in
                if case .songs(let songs) = panel {
                    for song in songs { covers.loadAnew(song.cover, for: .suggestion) }
                }
            }
        }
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
        // A new stack closes whatever the old one showed, so the arrival's Bop page sits right over the Paste screen.
        .id([box.arrivals, rebuilds])
        // This and the next are outside the stack an arrival rebuilds, which would miss a change in the same update.
        .onChange(of: box.state) { _, state in
            recordFollows(state)
        }
        .onChange(of: box.told) { old, new in
            for told in new.dropFirst(old.count) {
                let said = Texts.spoken(told)
                let ending =
                    switch told {
                    case .refused, .tryAgain: true
                    case .bopping, .openingIn, .takingAWhile, .boppinTakingAWhile: false
                    }
                guard ending, box.refusedClaimedLink else {
                    AccessibilityNotification.Announcement(said).post()
                    continue
                }
                // VoiceOver moves to the first screen as the link's screen closes, which would cut the reason off.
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
        .onChange(of: firstOpen.asksForAMusicApp, initial: true) { _, asks in
            guard asks else { return }
            firstOpen.askedForAMusicApp()
            // At once: the new stack would open on this screen and the picker both.
            presented = nil
            fadingOut = false
            recordAbove = false
            box.leftForMusicApps()
            pickerOpen.wrappedValue = true
        }
    }

    /// An overlay, so the record, wider than the screen, never widens the column.
    private func recordLayer(on screen: PasteScreenLayout.Screen, from origin: EdgeInsets) -> some View {
        Color.clear.overlay(alignment: .topLeading) {
            TimelineView(.animation(paused: glideOver)) { timeline in
                // Paused, the timeline keeps the last date it drew, which is from before the glide when the main thread
                // was held all through it.
                let now = glideOver ? Date.now : timeline.date
                let record = glide?.place(at: now) ?? PasteScreenLayout.record(on: screen)
                TurningRecord(
                    playing: false, waiting: box.state == .bopping, label: covers.image(box.label), turntable: turntable
                )
                .frame(width: record.diameter, height: record.diameter)
                .offset(x: record.x - origin.leading, y: record.y - origin.top)
                .opacity(glide?.opacity(at: now) ?? 1)
            }
        }
    }

    private var claimedWaiting: Bool {
        box.claimed != nil && box.state == .bopping
    }

    /// `landed` too, so this record goes in the same frame as the Bop page brings its own.
    private var drawnAbove: Bool {
        recordAbove && !box.state.landed
    }

    private func presentClaimedLink() {
        if let opening = box.claimed {
            if settingsOpen.wrappedValue || pickerOpen.wrappedValue {
                settingsOpenIn = nil
                pickerOpenIn = nil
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
                    covers.load(cover, for: .suggestion)
                    Task { await box.pick(link, cover: cover) }
                }
            }
            PasteField(box: box, greyed: box.waitingInSight, focused: $boxFocused)
                .fixedSize(horizontal: false, vertical: true)
                .layoutPriority(1)
                .accessibilitySortPriority(1)
        }
        .accessibilityElement(children: .contain)
        .animation(
            screensRunHoldsStill
                ? nil
                : .easeOut(duration: Look.Times.noteFadeIn).delay(
                    box.refusedClaimedLink ? Look.Times.noteAfterClaimedLink : 0),
            value: box.state.refusal
        )
        .padding(.horizontal, Look.Measures.columnPadding)
        .padding(.top, layout.suggestionsTop - screen.top)
        .padding(.bottom, layout.boxPadding)
        .frame(maxWidth: Look.Measures.column)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    /// Not in a toolbar, which gives the screen a navigation bar, whose height pushes everything under it down.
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
                .animation(
                    reduceMotion ? nil : Look.Curves.move.animation(duration: Look.Times.wordmarkMove),
                    value: layout.wordmark)
            if layout.topRowShown {
                Button {
                    settingsOpen.wrappedValue = true
                } label: {
                    // The back button's size and glass: `.buttonStyle(.glass)` pads it to 57 pt.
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
                    Label {
                        Text(Texts.settings)
                    } icon: {
                        Image("Faders")
                    }
                }
                .padding(.trailing, 16)
            }
        }
        // Read before the column, whose frame starts above the resting wordmark.
        .accessibilityElement(children: .contain)
        .accessibilitySortPriority(2)
    }

    private var screensRunHoldsStill: Bool {
        BuildSettings.main.screensRun
    }

    private func firstScreenRecord(for state: PasteBox.State, on screen: PasteScreenLayout.Screen)
        -> PasteScreenLayout.Record
    {
        switch FirstScreenRecord(state, tapped: false, reduceMotion: reduceMotion).place {
        case .waiting: PasteScreenLayout.record(.waiting, on: screen)
        case .rest, .sleeve: PasteScreenLayout.record(.rest, on: screen)
        }
    }

    private func placeRecord(on screen: PasteScreenLayout.Screen, first: Bool) {
        let rest = PasteScreenLayout.record(.rest, on: screen)
        let place =
            box.state.landed && !box.underBopPage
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
            glide = RecordGlide(
                .move, from: offScreen, to: rest, start: .now + Look.Times.launchDelay, moving: Look.Times.launch)
        }
    }

    private func recordFollows(_ state: PasteBox.State) {
        guard let screen = measuredScreen else { return }
        let now = Date.now
        let current = glide ?? .still(PasteScreenLayout.record(.rest, on: screen))
        if state == .received {
            recordAbove = false
            covers.loadAnew(box.label, for: .sleeve)
            glide = .still(PasteScreenLayout.record(.rest, on: screen))
            return
        }
        guard let bop = state.made else {
            // A Claimed link's record is handed over from the start of its wait.
            if !claimedWaiting { handOver.reset() }
            let place = firstScreenRecord(for: state, on: screen)
            glide =
                screensRunHoldsStill ? .still(place) : current.turned(to: place, at: now, reduceMotion: reduceMotion)
            return
        }
        // Not `box.label`: a pick's is its Suggestion's cover, which is tried once.
        covers.loadAnew(bop.cover, for: .sleeve)
        handOver.land(turning: screensRunHoldsStill || reduceMotion ? nil : turntable)
    }

    nonisolated private static func wholeScreen(_ geometry: GeometryProxy) -> PasteScreenLayout.Screen {
        let insets = geometry.safeAreaInsets
        return PasteScreenLayout.Screen(
            width: geometry.size.width + insets.leading + insets.trailing,
            height: geometry.size.height + insets.top + insets.bottom,
            top: insets.top,
            bottom: insets.bottom
        )
    }

    private var covered: Bool {
        settingsOpen.wrappedValue || pickerOpen.wrappedValue || box.state.made != nil || box.claimed != nil
    }

    private var settingsOpen: Binding<Bool> { open(in: $settingsOpenIn) }

    private var pickerOpen: Binding<Bool> { open(in: $pickerOpenIn) }

    private func open(in arrival: Binding<Int?>) -> Binding<Bool> {
        Binding(
            get: { arrival.wrappedValue == box.arrivals },
            set: { arrival.wrappedValue = $0 ? box.arrivals : nil }
        )
    }

    private var makerLanded: Binding<Bool> {
        Binding(
            get: { box.state.made != nil },
            set: { if !$0 { box.leftBopPage() } }
        )
    }
}

private struct PasteField: View {
    @Bindable var box: PasteBox
    let greyed: Bool
    var focused: FocusState<Bool>.Binding

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: Look.Measures.pasteBoxRadius)
        HStack(spacing: 8) {
            TextField(String(localized: Texts.pasteBoxPlaceholder), text: $box.text)
                .focused(focused)
                // Not disabled, which brought the box back from the Bop page with the keyboard up (iOS Devices run
                // 49673970892).
                .allowsHitTesting(!greyed)
                // VoiceOver or a hardware keyboard can still give it the focus.
                .onChange(of: focused.wrappedValue) { _, hasFocus in
                    if hasFocus, greyed { focused.wrappedValue = false }
                }
                .foregroundStyle(greyed ? Look.Colours.muted : Look.Colours.fg)
                .scaledFont(size: Look.Measures.pasteBoxText, relativeTo: .body)
                .accessibilityIdentifier("paste-box")
                // A cursor's blink caught at a different moment fails the Screens comparison.
                .tint(BuildSettings.main.screensRun ? .clear : nil)
                .frame(minHeight: Look.Measures.pasteBoxField)
                .padding(.leading, Look.Measures.pasteBoxTextInset)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .submitLabel(.go)
                .onSubmit { Task { await box.submit() } }
                .onChange(of: box.text) { old, new in
                    Task { await box.changed(from: old, to: new) }
                }
            if box.showsClearButton {
                Button {
                    box.clear()
                } label: {
                    ClearCross()
                        .frame(minWidth: Look.Measures.clearButton, minHeight: Look.Measures.clearButton)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text(Texts.pasteBoxClear))
                .accessibilityIdentifier("paste-box-clear")
            }
        }
        .padding(Look.Measures.pasteBoxPadding)
        .background { shape.fill(Look.Colours.pasteBoxFill).overlay { PaperGrain.tiles.clipShape(shape) } }
        .overlay(
            shape.strokeBorder(
                focused.wrappedValue ? Look.Colours.pasteBoxFocusedEdge : Look.Colours.pasteBoxEdge,
                lineWidth: Look.Measures.pasteBoxEdge))
    }
}

private struct ClearCross: View {
    @ScaledMetric(relativeTo: .body) private var scale: CGFloat = 1

    var body: some View {
        let side = Look.Measures.clearGlyph * scale
        let near = Look.Measures.clearGlyphInset * scale
        let far = side - near
        Path { cross in
            cross.move(to: CGPoint(x: near, y: near))
            cross.addLine(to: CGPoint(x: far, y: far))
            cross.move(to: CGPoint(x: far, y: near))
            cross.addLine(to: CGPoint(x: near, y: far))
        }
        .stroke(
            Look.Colours.clearGlyph,
            style: StrokeStyle(lineWidth: Look.Measures.clearGlyphStroke * scale, lineCap: .round)
        )
        .frame(width: side, height: side)
    }
}

private struct RefusalNote: View {
    let refusal: Refusal
    let canTryAgain: Bool
    let tryAgain: () -> Void

    var body: some View {
        VStack(spacing: Look.Measures.tryAgainGap) {
            if !refusal.isNoAnswer {
                Text(Texts.says(refusal))
                    .scaledFont(size: Look.Measures.noteText, relativeTo: .subheadline)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityIdentifier("refusal")
            }
            if canTryAgain {
                Button(action: tryAgain) {
                    Text(Texts.tryAgain)
                        .scaledFont(size: Look.Measures.tryAgainText, weight: .medium, relativeTo: .subheadline)
                        .padding(.horizontal, Look.Measures.tryAgainPaddingHorizontal)
                        .frame(minHeight: Look.Measures.tryAgain)
                        .overlay(
                            RoundedRectangle(cornerRadius: Look.Measures.buttonRadius)
                                .strokeBorder(Look.Colours.tryAgainEdge, lineWidth: Look.Measures.tryAgainEdge)
                        )
                }
                .foregroundStyle(Look.Colours.fg)
            }
        }
        .padding(.vertical, Look.Measures.notePaddingVertical)
        .padding(.horizontal, Look.Measures.notePaddingHorizontal)
        .frame(maxWidth: .infinity)
        .background(Look.Colours.bg, in: RoundedRectangle(cornerRadius: Look.Measures.noteRadius))
        .overlay(
            RoundedRectangle(cornerRadius: Look.Measures.noteRadius).strokeBorder(
                Look.Colours.refusalNoteEdge, lineWidth: Look.Measures.noteEdge))
    }
}
