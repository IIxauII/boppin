import BoppinKit
import SwiftUI

struct FirstOpenSlides: View {
    @Binding var slide: FirstOpenSlide
    let done: () -> Void
    @Environment(FirstOpen.self) private var firstOpen
    @Environment(SavedMusicApp.self) private var saved
    @State private var list = MusicAppsList(api: BoppinAPI(base: BuildSettings.main.apiBase))

    var body: some View {
        Group {
            if slide == .sentASong, let musicApp = saved.musicApp {
                LeadsToTheSetupPage(done: done) { setUp in
                    SentASongSlide(musicApp: musicApp.name, setUp: setUp, notNow: done)
                }
            } else if slide == .whereLinksOpen || slide == .sentASong {
                WhereLinksOpenSlide(
                    list: list,
                    notNow: { go(to: firstOpen.slideAfterWhereLinksOpen(picked: nil)) },
                    choose: { go(to: firstOpen.slideAfterWhereLinksOpen(picked: $0)) }
                )
            } else {
                HowToShareSlide(button: Texts.next) {
                    go(to: FirstOpen.slideAfterHowToShare(list.listed))
                }
            }
        }
        .task { await list.load(telling: saved) }
        .onChange(of: FirstOpen.skipsWhereLinksOpen(list.listed)) { _, skipped in
            if skipped && slide == .whereLinksOpen { done() }
        }
    }

    private func go(to next: FirstOpenSlide) {
        if next == .closed { done() } else { slide = next }
    }
}

/// In a stack of its own, so the setup page opens over whatever page is under the slides or the sheet.
private struct LeadsToTheSetupPage<Slide: View>: View {
    let done: () -> Void
    @ViewBuilder let slide: (_ setUp: @escaping () -> Void) -> Slide
    @State private var settingUp = false

    var body: some View {
        NavigationStack {
            slide { settingUp = true }
                .toolbarVisibility(.hidden, for: .navigationBar)
                .navigationDestination(isPresented: $settingUp) {
                    CatchingSetup()
                        .toolbar {
                            ToolbarItem(placement: .topBarTrailing) {
                                Button(action: done) { Text(Texts.done) }.tint(Look.Colours.fg)
                            }
                        }
                }
        }
    }
}

struct HowToShareSlide: View {
    let button: LocalizedStringResource
    /// None on a first open, where no music app is picked yet and slide 3 offers the same.
    var setUp: (() -> Void)?
    let action: () -> Void

    var body: some View {
        Slide(title: Texts.howToShare) {
            VStack(alignment: .leading, spacing: 20) {
                ShareSheetPicture()
                VStack(alignment: .leading, spacing: 8) {
                    Text(Texts.howToShareLine)
                        .scaledFont(size: 17, relativeTo: .body)
                        .fixedSize(horizontal: false, vertical: true)
                    SentASongLine(setUp: setUp)
                    Text(Texts.howToShareMore)
                        .scaledFont(size: 15, relativeTo: .subheadline)
                        .foregroundStyle(.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        } bottom: {
            WideButton(label: button, filled: true, action: action)
        }
    }
}

private struct SentASongLine: View {
    let setUp: (() -> Void)?

    /// Never opened: a link in a text acts only through its address.
    private static let setupPage = URL(string: "boppin:setup")!

    var body: some View {
        Text(said)
            .scaledFont(size: 17, relativeTo: .body)
            .fixedSize(horizontal: false, vertical: true)
            .tint(Look.Colours.fg)
            .environment(
                \.openURL,
                OpenURLAction { _ in
                    setUp?()
                    return .handled
                })
    }

    private var said: AttributedString {
        var said = Texts.howToShareSentASong(leadingTo: setUp == nil ? nil : Self.setupPage)
        if let link = said.runs.first(where: { $0.link != nil }) { said[link.range].underlineStyle = .single }
        return said
    }
}

private struct SentASongSlide: View {
    let musicApp: String
    let setUp: () -> Void
    let notNow: () -> Void

    var body: some View {
        Slide(title: Texts.sentASongTitle) {
            VStack(spacing: 16) {
                WayToOpen(name: Texts.openInMyMusicAppTitle, how: Texts.sentASongShareIt(openingIn: musicApp)) {
                    ShareSheetActions { ShareSheetAction.openInMyMusicApp }
                        .asAPicture()
                        // The heading above says the same name.
                        .accessibilityHidden(true)
                }
                WayToOpen(name: Texts.catchingTitle, how: Texts.sentASongTapTheLink(openingIn: musicApp)) {}
            }
        } bottom: {
            VStack(spacing: 8) {
                WideButton(label: Texts.setUp, filled: true, action: setUp)
                WideButton(label: Texts.notNow, filled: false, action: notNow)
            }
        }
    }
}

private struct WayToOpen<Picture: View>: View {
    let name: LocalizedStringResource
    let how: String
    @ViewBuilder let picture: Picture

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(name)
                .scaledFont(size: 17, weight: .semibold, relativeTo: .body)
                .fixedSize(horizontal: false, vertical: true)
            Text(verbatim: how)
                .scaledFont(size: 17, relativeTo: .body)
                .fixedSize(horizontal: false, vertical: true)
            picture
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .overlay(RoundedRectangle(cornerRadius: Look.Measures.buttonRadius).strokeBorder(Look.Colours.lineStrong))
    }
}

private struct WhereLinksOpenSlide: View {
    let list: MusicAppsList
    let notNow: () -> Void
    let choose: (MusicApp) -> Void
    @ScaledMetric(relativeTo: .body) private var mark: CGFloat = Look.Measures.musicAppMark

    var body: some View {
        Slide(title: Texts.whereLinksOpen) {
            if case .success(let musicApps)? = list.listed {
                VStack(spacing: Look.Measures.musicAppsGap) {
                    ForEach(musicApps.musicApps, id: \.id) { musicApp in
                        Button {
                            choose(musicApp)
                        } label: {
                            HStack(spacing: Look.Measures.musicAppGap) {
                                MusicAppMark(
                                    id: musicApp.id, name: musicApp.name, size: min(mark, MusicAppMark.largest))
                                Text(verbatim: musicApp.name)
                                    .scaledFont(size: Look.Measures.musicAppText, weight: .semibold, relativeTo: .body)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                            }
                            .padding(.leading, Look.Measures.musicAppPaddingLeading)
                            .padding(.trailing, Look.Measures.musicAppPaddingTrailing)
                            .outlined(minHeight: Look.Measures.musicAppRow, radius: Look.Measures.musicAppRadius)
                        }
                        .buttonStyle(RowStyle(radius: Look.Measures.musicAppRadius))
                    }
                }
            } else {
                ProgressView().frame(maxWidth: .infinity)
            }
        } bottom: {
            WideButton(label: Texts.notNow, filled: false, action: notNow)
        }
    }
}

private struct Slide<Content: View, Bottom: View>: View {
    let title: LocalizedStringResource
    @ViewBuilder let content: Content
    @ViewBuilder let bottom: Bottom

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 32) {
                Text(title)
                    .scaledFont(size: Look.Measures.title, weight: .bold, relativeTo: .largeTitle)
                    .tracking(Look.Measures.title * Look.Measures.titleTracking)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.isHeader)
                content
            }
            .padding(.horizontal, Look.Measures.columnPadding)
            .padding(.top, 40)
            .frame(maxWidth: Look.Measures.column, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .background { PaperGrain().ignoresSafeArea() }
        .safeAreaInset(edge: .bottom) {
            bottom
                .padding(.horizontal, Look.Measures.columnPadding)
                .padding(.vertical, 12)
                .frame(maxWidth: Look.Measures.column)
                .frame(maxWidth: .infinity)
                .background { PaperGrain().ignoresSafeArea(edges: .bottom) }
        }
    }
}

private struct WideButton: View {
    let label: LocalizedStringResource
    let filled: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(label)
                .scaledFont(size: 17, weight: .semibold, relativeTo: .body)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
                .foregroundStyle(filled ? Look.Colours.bg : Look.Colours.fg)
                .padding(.horizontal, 12)
                .frame(maxWidth: .infinity, minHeight: 52)
                .background(
                    RoundedRectangle(cornerRadius: Look.Measures.buttonRadius).fill(
                        filled ? Look.Colours.fg : Color.clear)
                )
                .overlay {
                    if !filled {
                        RoundedRectangle(cornerRadius: Look.Measures.buttonRadius).strokeBorder(Look.Colours.lineStrong)
                    }
                }
                .contentShape(RoundedRectangle(cornerRadius: Look.Measures.buttonRadius))
        }
        .buttonStyle(.plain)
    }
}

extension View {
    fileprivate func outlined(minHeight: CGFloat, radius: CGFloat) -> some View {
        frame(minHeight: minHeight)
            .contentShape(RoundedRectangle(cornerRadius: radius))
            .overlay(RoundedRectangle(cornerRadius: radius).strokeBorder(Look.Colours.musicAppEdge))
    }
}

extension View {
    func firstOpenSlides() -> some View {
        modifier(FirstOpenSlidesCover())
    }

    func howToShare(isPresented: Binding<Bool>) -> some View {
        sheet(isPresented: isPresented) {
            let close = { isPresented.wrappedValue = false }
            LeadsToTheSetupPage(done: close) { setUp in
                HowToShareSlide(button: Texts.done, setUp: setUp, action: close)
            }
        }
    }
}

private struct FirstOpenSlidesCover: ViewModifier {
    @Environment(FirstOpen.self) private var firstOpen
    /// Comes back only when the system ended the boppin app: it drops what the scene kept when a person closes the app.
    @SceneStorage("firstOpenSlide") private var slide = FirstOpenSlide.closed
    @State private var open = false

    /// No test may count on a slide another left, and none can test this: after the home button and XCTest's terminate
    /// the boppin app came back past the slides (iOS Devices run 49673970892).
    private static let restoresSlide = !BuildSettings.main.screensRun

    func body(content: Content) -> some View {
        content
            .onAppear {
                let opensOn = firstOpen.slideOnOpening(kept: Self.restoresSlide ? slide : .closed)
                slide = opensOn
                open = opensOn != .closed
            }
            .fullScreenCover(isPresented: $open) {
                FirstOpenSlides(slide: $slide) {
                    open = false
                    slide = .closed
                    firstOpen.closedSlides()
                }
            }
    }
}

/// Not an alert, whose text stops growing with the person's text size, nor a sheet, whose glass and height failed the
/// Screens audit's contrast and clipped text checks.
struct NextTimeCard: View {
    @Environment(FirstOpen.self) private var firstOpen

    var body: some View {
        if let musicApp = firstOpen.asking {
            let shape = RoundedRectangle(cornerRadius: Look.Measures.buttonRadius)
            let question = Texts.nextTimeQuestion(musicApp.name)
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(verbatim: question)
                        .scaledFont(size: 17, weight: .semibold, relativeTo: .body)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(Texts.nextTimeDetail)
                        .scaledFont(size: 15, relativeTo: .subheadline)
                        .foregroundStyle(.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
                // Stacked: side by side in a ViewThatFits, the Screens audit found their text couldn't grow.
                VStack(spacing: 8) {
                    WideButton(label: Texts.nextTimeYes, filled: true) { firstOpen.answer(yes: true) }
                    WideButton(label: Texts.notNow, filled: false) { firstOpen.answer(yes: false) }
                }
            }
            .padding(16)
            .background { shape.fill(Look.Colours.bg).overlay { PaperGrain.tiles.clipShape(shape) } }
            .overlay(shape.strokeBorder(Look.Colours.fg))
            .padding(.horizontal, 20)
            .padding(.bottom, 8)
            .accessibilityElement(children: .contain)
            .onAppear { AccessibilityNotification.Announcement(question).post() }
        }
    }
}
