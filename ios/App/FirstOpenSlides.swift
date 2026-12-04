import BoppinKit
import SwiftUI

/// The two slides a new person sees once, on first open: how to share, then where boppin links should open. Slide 2
/// is skipped, as if Not now was tapped, when the music apps can't be listed.
struct FirstOpenSlides: View {
    let done: () -> Void
    @Environment(FirstOpen.self) private var firstOpen
    @Environment(SavedMusicApp.self) private var saved
    @State private var list = MusicAppsList()
    @State private var onWhereLinksOpen = false

    var body: some View {
        Group {
            if onWhereLinksOpen {
                WhereLinksOpenSlide(list: list, notNow: done) { musicApp in
                    firstOpen.chose(musicApp, saved: saved)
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

/// Slide 1, also opened alone from Settings and the Bop page's footer: Share in the music app, More where it has its
/// own share screen, then boppin; and how to add boppin to the share sheet's Favorites.
struct HowToShareSlide: View {
    let button: LocalizedStringResource
    let action: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 32) {
                Text(Texts.howToShare)
                    .scaledFont(size: 34, weight: .bold, relativeTo: .largeTitle)
                    .tracking(-1.2)
                    .accessibilityAddTraits(.isHeader)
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
            .padding(.horizontal, 20)
            .padding(.top, 40)
            .frame(maxWidth: 600, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .safeAreaInset(edge: .bottom) {
            FilledButton(label: button, action: action)
                .padding(.horizontal, 20)
                .padding(.vertical, 12)
                .frame(maxWidth: 600)
                .background(Color(uiColor: .systemBackground))
        }
    }
}

/// Slide 2: the music apps in the Worker's order for the person's country, or Not now.
private struct WhereLinksOpenSlide: View {
    let list: MusicAppsList
    let notNow: () -> Void
    let choose: (MusicApp) -> Void
    @ScaledMetric(relativeTo: .body) private var mark: CGFloat = 24

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                Text(Texts.whereLinksOpen)
                    .scaledFont(size: 34, weight: .bold, relativeTo: .largeTitle)
                    .tracking(-1.2)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.isHeader)
                if case .success(let musicApps)? = list.listed {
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
                                .frame(minHeight: 56)
                                .contentShape(RoundedRectangle(cornerRadius: 12))
                                .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color.primary.opacity(0.28)))
                            }
                            .foregroundStyle(.primary)
                        }
                    }
                    Text(Texts.savedMusicAppKept)
                        .scaledFont(size: 13, relativeTo: .footnote)
                        .foregroundStyle(.muted)
                        .fixedSize(horizontal: false, vertical: true)
                } else {
                    ProgressView().frame(maxWidth: .infinity)
                }
            }
            .padding(.horizontal, 20)
            .padding(.top, 40)
            .frame(maxWidth: 600, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .safeAreaInset(edge: .bottom) {
            Button(action: notNow) {
                Text(Texts.notNow)
                    .scaledFont(size: 17, weight: .semibold, relativeTo: .body)
                    .frame(maxWidth: .infinity, minHeight: 52)
                    .contentShape(RoundedRectangle(cornerRadius: 12))
                    .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color.primary.opacity(0.28)))
            }
            .foregroundStyle(.primary)
            .padding(.horizontal, 20)
            .padding(.vertical, 12)
            .frame(maxWidth: 600)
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
        HStack(alignment: .center, spacing: 16) {
            icon.accessibilityHidden(true)
            Text(text)
                .scaledFont(size: 17, relativeTo: .body)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

/// A share sheet's button as the person will see it: the symbol in a round frame.
private struct StepSymbol: View {
    let name: String

    var body: some View {
        Image(systemName: name)
            .font(.system(size: 18, weight: .medium))
            .frame(width: 44, height: 44)
            .overlay(Circle().strokeBorder(Color.primary.opacity(0.28)))
    }
}

/// boppin.de's filled button: the page's ink with the background's colour on it.
private struct FilledButton: View {
    let label: LocalizedStringResource
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(label)
                .scaledFont(size: 17, weight: .semibold, relativeTo: .body)
                .foregroundStyle(Color(uiColor: .systemBackground))
                .frame(maxWidth: .infinity, minHeight: 52)
                .background(RoundedRectangle(cornerRadius: 12).fill(Color.primary))
        }
    }
}

extension View {
    /// The slides over the boppin app on its first open; they are marked shown as they open.
    func firstOpenSlides() -> some View {
        modifier(FirstOpenSlidesCover())
    }

    /// "Go straight to … next time?", once, when the person comes back from the first music app they opened.
    func nextTimeQuestion() -> some View {
        modifier(NextTimeQuestion())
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
    @Environment(SavedMusicApp.self) private var saved
    @Environment(\.scenePhase) private var scenePhase

    func body(content: Content) -> some View {
        // An alert closes only through its buttons, which answer it: the binding has nothing left to do.
        let asked = Binding(get: { firstOpen.nextTime != nil }, set: { _ in })
        content
            .onChange(of: scenePhase) { _, phase in
                switch phase {
                case .background: firstOpen.wentAway()
                case .active: firstOpen.cameBack(saved: saved)
                default: break
                }
            }
            .alert(Text(verbatim: firstOpen.nextTime.map { Texts.nextTimeQuestion($0.name) } ?? ""), isPresented: asked) {
                Button(role: .cancel) {
                    firstOpen.answer(yes: false, saved: saved)
                } label: {
                    Text(Texts.notNow)
                }
                Button {
                    firstOpen.answer(yes: true, saved: saved)
                } label: {
                    Text(Texts.nextTimeYes)
                }
            } message: {
                Text(Texts.nextTimeDetail)
            }
    }
}
