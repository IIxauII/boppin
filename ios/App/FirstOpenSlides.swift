import BoppinKit
import SwiftUI

/// The two slides a new person sees once, on first open: how to share, then where boppin links should open.
struct FirstOpenSlides: View {
    let done: () -> Void
    @Environment(FirstOpen.self) private var firstOpen
    @State private var list = MusicAppsList()
    @State private var onWhereLinksOpen = false

    var body: some View {
        Group {
            if onWhereLinksOpen {
                WhereLinksOpenSlide(list: list, notNow: done) { musicApp in
                    firstOpen.chose(musicApp)
                    done()
                }
            } else {
                HowToShareSlide(button: Texts.next) {
                    if FirstOpen.skipsWhereLinksOpen(list.listed) { done() } else { onWhereLinksOpen = true }
                }
            }
        }
        // Read while slide 1 is up, so slide 2 usually opens on the list.
        .task { await list.loadOnce() }
        .onChange(of: FirstOpen.skipsWhereLinksOpen(list.listed)) { _, skipped in
            if skipped && onWhereLinksOpen { done() }
        }
    }
}

/// Slide 1, also opened alone from Settings and the Bop page's footer.
struct HowToShareSlide: View {
    let button: LocalizedStringResource
    let action: () -> Void

    var body: some View {
        Slide(title: Texts.howToShare) {
            VStack(alignment: .leading, spacing: 32) {
                VStack(alignment: .leading, spacing: 20) {
                    Step(Texts.howToShareTapShare) { StepSymbol(name: "square.and.arrow.up") }
                    Step(Texts.howToShareTapMore) { StepSymbol(name: "ellipsis") }
                    Step(Texts.howToShareTapBoppin) {
                        TurningRecord(playing: false).frame(width: 44, height: 44)
                    }
                }
                VStack(alignment: .leading, spacing: 8) {
                    Text(Texts.favoritesHeading)
                        .scaledFont(size: 19, weight: .semibold, relativeTo: .title3)
                        .accessibilityAddTraits(.isHeader)
                    Text(Texts.favoritesSteps)
                        .scaledFont(size: 17, relativeTo: .body)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        } bottom: {
            WideButton(label: button, filled: true, action: action)
        }
    }
}

private struct WhereLinksOpenSlide: View {
    let list: MusicAppsList
    let notNow: () -> Void
    let choose: (MusicApp) -> Void
    @ScaledMetric(relativeTo: .body) private var mark: CGFloat = 24

    var body: some View {
        Slide(title: Texts.whereLinksOpen) {
            if case .success(let musicApps)? = list.listed {
                VStack(alignment: .leading, spacing: 24) {
                    VStack(spacing: 8) {
                        ForEach(musicApps.musicApps, id: \.id) { musicApp in
                            Button {
                                choose(musicApp)
                            } label: {
                                HStack(spacing: 14) {
                                    MusicAppMark(id: musicApp.id, name: musicApp.name, size: min(mark, MusicAppMark.largest))
                                    Text(verbatim: musicApp.name)
                                        .scaledFont(size: 17, weight: .semibold, relativeTo: .body)
                                        .frame(maxWidth: .infinity, alignment: .leading)
                                }
                                .padding(.horizontal, 14)
                                .outlined(minHeight: 56)
                            }
                            .foregroundStyle(.primary)
                        }
                    }
                    Text(Texts.savedMusicAppKept)
                        .scaledFont(size: 13, relativeTo: .footnote)
                        .foregroundStyle(.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
            } else {
                ProgressView().frame(maxWidth: .infinity)
            }
        } bottom: {
            WideButton(label: Texts.notNow, filled: false, action: notNow)
        }
    }
}

/// A slide's column: its title, what it holds scrolling under it, and its button held at the bottom.
private struct Slide<Content: View, Bottom: View>: View {
    let title: LocalizedStringResource
    @ViewBuilder let content: Content
    @ViewBuilder let bottom: Bottom

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 32) {
                Text(title)
                    .scaledFont(size: 34, weight: .bold, relativeTo: .largeTitle)
                    .tracking(-1.2)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.isHeader)
                content
            }
            .padding(.horizontal, 20)
            .padding(.top, 40)
            .frame(maxWidth: 600, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .safeAreaInset(edge: .bottom) {
            bottom
                .padding(.horizontal, 20)
                .padding(.vertical, 12)
                .frame(maxWidth: 600)
                .frame(maxWidth: .infinity)
                .background(Color(uiColor: .systemBackground))
        }
    }
}

private struct Step<Icon: View>: View {
    let text: LocalizedStringResource
    let icon: Icon

    init(_ text: LocalizedStringResource, @ViewBuilder icon: () -> Icon) {
        self.text = text
        self.icon = icon()
    }

    var body: some View {
        HStack(spacing: 16) {
            icon.accessibilityHidden(true)
            Text(text)
                .scaledFont(size: 17, relativeTo: .body)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

/// Drawn as the share sheet draws its button, so the person knows it when they see it.
private struct StepSymbol: View {
    let name: String

    var body: some View {
        Image(systemName: name)
            .font(.system(size: 18, weight: .medium))
            .frame(width: 44, height: 44)
            .overlay(Circle().strokeBorder(Color.lineStrong))
    }
}

/// boppin.de's `.btn`: filled in the page's ink, or outlined.
private struct WideButton: View {
    let label: LocalizedStringResource
    let filled: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(label)
                .scaledFont(size: 17, weight: .semibold, relativeTo: .body)
                .foregroundStyle(filled ? Color(uiColor: .systemBackground) : .primary)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 8)
                .background(RoundedRectangle(cornerRadius: 12).fill(filled ? Color.primary : .clear))
                .outlined(minHeight: 52)
        }
    }
}

private extension View {
    /// boppin.de's outlined row and button.
    func outlined(minHeight: CGFloat) -> some View {
        frame(minHeight: minHeight)
            .contentShape(RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color.lineStrong))
    }
}

extension View {
    /// The slides over the boppin app on its first open.
    func firstOpenSlides() -> some View {
        modifier(FirstOpenSlidesCover())
    }

    /// "Go straight to … next time?", once, when the person comes back from the first music app they opened.
    func nextTimeQuestion() -> some View {
        modifier(NextTimeQuestion())
    }

    /// How to share in Settings and the Bop page's footer: slide 1 alone, closed with Done.
    func howToShare(isPresented: Binding<Bool>) -> some View {
        sheet(isPresented: isPresented) {
            HowToShareSlide(button: Texts.done) { isPresented.wrappedValue = false }
        }
    }
}

private struct FirstOpenSlidesCover: ViewModifier {
    @Environment(FirstOpen.self) private var firstOpen
    @State private var open = false

    func body(content: Content) -> some View {
        content
            .onAppear {
                guard !firstOpen.slidesShown else { return }
                firstOpen.slidesOpened()
                open = true
            }
            .fullScreenCover(isPresented: $open) {
                FirstOpenSlides { open = false }
            }
    }
}

private struct NextTimeQuestion: ViewModifier {
    @Environment(FirstOpen.self) private var firstOpen
    @Environment(\.scenePhase) private var scenePhase
    // Kept after the answer, so the question doesn't empty while the sheet slides away.
    @State private var question = ""

    func body(content: Content) -> some View {
        // A sheet swiped away is Not now; after a button's answer, answering again changes nothing.
        let asked = Binding(get: { firstOpen.asking != nil }, set: { if !$0 { firstOpen.answer(yes: false) } })
        content
            .onChange(of: scenePhase) { _, phase in
                switch phase {
                case .background: firstOpen.wentAway()
                case .active: firstOpen.cameBack()
                default: break
                }
            }
            .onChange(of: firstOpen.asking) { _, musicApp in
                if let musicApp { question = Texts.nextTimeQuestion(musicApp.name) }
            }
            // A sheet, not an alert: an alert's text stops growing with the person's text size.
            .sheet(isPresented: asked) {
                ScrollView {
                    VStack(alignment: .leading, spacing: 24) {
                        VStack(alignment: .leading, spacing: 8) {
                            Text(verbatim: firstOpen.asking.map { Texts.nextTimeQuestion($0.name) } ?? question)
                                .scaledFont(size: 24, weight: .bold, relativeTo: .title2)
                                .fixedSize(horizontal: false, vertical: true)
                                .accessibilityAddTraits(.isHeader)
                            Text(Texts.nextTimeDetail)
                                .scaledFont(size: 17, relativeTo: .body)
                                .foregroundStyle(.muted)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        VStack(spacing: 8) {
                            WideButton(label: Texts.nextTimeYes, filled: true) { firstOpen.answer(yes: true) }
                            WideButton(label: Texts.notNow, filled: false) { firstOpen.answer(yes: false) }
                        }
                    }
                    .padding(20)
                    .padding(.top, 12)
                }
                .presentationDetents([.medium, .large])
            }
    }
}
