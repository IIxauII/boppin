import BoppinKit
import SwiftUI

/// Which of the First-open slides shows, kept with the scene (`FirstOpenSlidesCover`).
enum FirstOpenSlide: Int {
    case closed, howToShare, whereLinksOpen
}

/// The two slides a new person sees once, on first open: how to share, then where boppin links should open.
struct FirstOpenSlides: View {
    @Binding var slide: FirstOpenSlide
    let done: () -> Void
    @Environment(FirstOpen.self) private var firstOpen
    @Environment(SavedMusicApp.self) private var saved
    @State private var list = MusicAppsList(api: BoppinAPI(base: BuildSettings.main.apiBase))

    var body: some View {
        Group {
            if slide == .whereLinksOpen {
                WhereLinksOpenSlide(list: list, notNow: done) { musicApp in
                    firstOpen.chose(musicApp)
                    done()
                }
            } else {
                HowToShareSlide(button: Texts.next) {
                    if FirstOpen.skipsWhereLinksOpen(list.listed) { done() } else { slide = .whereLinksOpen }
                }
            }
        }
        // Read while slide 1 is up, so slide 2 usually opens on the list.
        .task { await list.load(telling: saved) }
        .onChange(of: FirstOpen.skipsWhereLinksOpen(list.listed)) { _, skipped in
            if skipped && slide == .whereLinksOpen { done() }
        }
    }
}

/// Slide 1, also opened alone from Settings and the Bop page's footer.
struct HowToShareSlide: View {
    let button: LocalizedStringResource
    let action: () -> Void

    var body: some View {
        Slide(title: Texts.howToShare) {
            VStack(alignment: .leading, spacing: 20) {
                ShareSheetPicture()
                VStack(alignment: .leading, spacing: 8) {
                    Text(Texts.howToShareLine)
                        .scaledFont(size: 17, relativeTo: .body)
                        .fixedSize(horizontal: false, vertical: true)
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
                                MusicAppMark(id: musicApp.id, name: musicApp.name, size: min(mark, MusicAppMark.largest))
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

/// A slide's column: its title, what it holds scrolling under it, and its button held at the bottom.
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

/// boppin.de's `.btn`: filled in the page's ink, or outlined.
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
                .background(RoundedRectangle(cornerRadius: Look.Measures.buttonRadius).fill(filled ? Look.Colours.fg : Color.clear))
                .overlay {
                    if !filled { RoundedRectangle(cornerRadius: Look.Measures.buttonRadius).strokeBorder(Look.Colours.lineStrong) }
                }
                .contentShape(RoundedRectangle(cornerRadius: Look.Measures.buttonRadius))
        }
        .buttonStyle(.plain)
    }
}

private extension View {
    /// boppin.de's outlined row.
    func outlined(minHeight: CGFloat, radius: CGFloat) -> some View {
        frame(minHeight: minHeight)
            .contentShape(RoundedRectangle(cornerRadius: radius))
            .overlay(RoundedRectangle(cornerRadius: radius).strokeBorder(Look.Colours.musicAppEdge))
    }
}

extension View {
    /// The slides over the boppin app on its first open.
    func firstOpenSlides() -> some View {
        modifier(FirstOpenSlidesCover())
    }

    /// Tells `FirstOpen` when boppin leaves the front and comes back, which is when "next time?" is asked.
    func watchesComingBack() -> some View {
        modifier(ComingBack())
    }

    /// How to share in Settings and the Bop page's footer: slide 1 alone, closed with Done.
    func howToShare(isPresented: Binding<Bool>) -> some View {
        sheet(isPresented: isPresented) {
            HowToShareSlide(button: Texts.done) { isPresented.wrappedValue = false }
        }
    }
}

/// The slides open once, for a new person. The slide showing is kept with the scene, so when the system ends the
/// boppin app during the slides they come back on the same slide; a person who closes the boppin app themselves starts
/// past them, as the system then drops what the scene kept.
private struct FirstOpenSlidesCover: ViewModifier {
    @Environment(FirstOpen.self) private var firstOpen
    @SceneStorage("firstOpenSlide") private var slide = FirstOpenSlide.closed
    @State private var open = false

    /// A Screens run never comes back to a slide: no test may count on what another left. Nor does a UI test end the
    /// boppin app as the system does: after the home button and XCTest's terminate it came back past the slides, on
    /// both devices of iOS Devices run 49673970892, every try.
    private static let restoresSlide = !BuildSettings.main.screensRun

    func body(content: Content) -> some View {
        content
            .onAppear {
                if !firstOpen.slidesShown {
                    firstOpen.slidesOpened()
                    slide = .howToShare
                    open = true
                } else if slide != .closed && Self.restoresSlide {
                    open = true
                } else {
                    slide = .closed
                }
            }
            .fullScreenCover(isPresented: $open) {
                FirstOpenSlides(slide: $slide) {
                    open = false
                    slide = .closed
                }
            }
    }
}

private struct ComingBack: ViewModifier {
    @Environment(FirstOpen.self) private var firstOpen
    @Environment(\.scenePhase) private var scenePhase

    func body(content: Content) -> some View {
        content
            .onChange(of: scenePhase) { _, phase in
                switch phase {
                case .background: firstOpen.wentAway()
                case .active: firstOpen.cameBack()
                default: break
                }
            }
    }
}

/// "Go straight to … next time?" held at the bottom of the Bop page the person came back to, as boppin.de's save
/// offer. A card in the page, not an alert or a sheet: an alert's text stops growing with the person's text size, and
/// a sheet's glass and height failed the Screens audit's contrast and clipped text checks.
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
                // Stacked, as on the slides: side by side in a ViewThatFits, the audit found their text couldn't grow.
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
