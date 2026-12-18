import BoppinKit
import SwiftUI
import UIKit

/// A bop's page, as boppin.de's: the cover with the record behind it, the title across, the artist and the album
/// beside Copy and Share, then the music apps, the Saved music app first, cut at `shown`, the rest behind More apps.
/// While a look runs, each real link replaces its search link as it is found, and coming back to boppin asks for the
/// links found meanwhile (`LiveBop`).
struct BopPage: View {
    @State private var liveBop: LiveBop
    /// Copy is filled for the Maker, who came to copy the link.
    let maker: Bool
    /// The Maker's wait landed here: the record slips out of the sleeve from the page's first frame, on the first
    /// screen's turntable (`RecordHandOver`).
    let landing: Bool
    /// The cover the sleeve shows, once loaded, for Share's preview.
    @State private var shownCover: Image?
    @Environment(SavedMusicApp.self) private var saved
    @Environment(FirstOpen.self) private var firstOpen
    @Environment(\.dynamicTypeSize) private var textSize
    @Environment(\.scenePhase) private var scenePhase

    init(bop: Bop, looking: Bool, askedAt: LiveBop.Clock, maker: Bool, landing: Bool = false) {
        let api = BoppinAPI(base: BuildSettings.main.apiBase)
        self.init(liveBop: LiveBop(bop, looking: looking, api: api, clock: askedAt), maker: maker, landing: landing)
    }

    /// A Claimed link's page listens on the opening's own LiveBop, which Auto-opens a real link found in time.
    init(liveBop: LiveBop, maker: Bool, landing: Bool = false) {
        _liveBop = State(initialValue: liveBop)
        self.maker = maker
        self.landing = landing
    }

    var body: some View {
        let bop = liveBop.bop
        let passOn = PassOn(bop)
        let order = MusicAppOrder(bop, saved: saved.id)
        // At the accessibility text sizes the artist beside Copy and Share would wrap a word to a line.
        let meta =
            textSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.Measures.roundButtonsLeading))
            : AnyLayout(HStackLayout(spacing: Look.Measures.roundButtonsLeading))
        ScrollView {
            VStack(spacing: 0) {
                CoverAndRecord(bop: bop, passOn: passOn, landing: landing, shown: $shownCover)
                    .padding(.bottom, Look.Measures.bopPageGap)
                VStack(alignment: .leading, spacing: 0) {
                    Text(bop.title)
                        .scaledFont(size: Look.Measures.title, weight: .bold, relativeTo: .largeTitle)
                        .tracking(Look.Measures.title * Look.Measures.titleTracking)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityAddTraits(.isHeader)
                    meta {
                        VStack(alignment: .leading, spacing: Look.Measures.albumGap) {
                            if !bop.artist.isEmpty {
                                Text(bop.artist).scaledFont(size: Look.Measures.artist, relativeTo: .title3)
                            }
                            if let album = bop.album {
                                Text(album).scaledFont(size: Look.Measures.album, relativeTo: .subheadline)
                                    .foregroundStyle(.muted)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        PassOnButtons(passOn: passOn, cover: shownCover, copyFilled: maker)
                    }
                    .padding(.top, Look.Measures.artistGap)
                    .padding(.bottom, Look.Measures.metaRulePadding)
                    Rectangle()
                        .fill(Look.Colours.metaRule)
                        .frame(height: Look.Measures.metaRule)
                        .accessibilityHidden(true)
                    VStack(spacing: Look.Measures.musicAppsGap) {
                        ForEach(order.shown, id: \.id) { MusicAppRow(link: $0) }
                        if !order.more.isEmpty {
                            MoreMusicApps(links: order.more)
                        }
                    }
                    .padding(.top, Look.Measures.musicAppsTop)
                    .accessibilityElement(children: .contain)
                    .accessibilityLabel(Text(Texts.listenOn))
                }
                BopPageFooter()
                    .padding(.top, 28)
            }
            .padding(.horizontal, Look.Measures.bopPagePaddingHorizontal)
            .padding(.top, Look.Measures.bopPagePaddingTop)
            .frame(maxWidth: Look.Measures.bopPage)
            .frame(maxWidth: .infinity)
        }
        .background { PaperGrain().ignoresSafeArea() }
        .safeAreaInset(edge: .bottom) {
            NextTimeCard().frame(maxWidth: Look.Measures.bopPage)
        }
        .navigationBarTitleDisplayMode(.inline)
        .task { await liveBop.listen() }
        // From the start: a wait that ended while boppin was in the background makes the page there.
        .onChange(of: scenePhase, initial: true) { _, phase in
            switch phase {
            case .background: liveBop.wentAway()
            case .active: Task { await liveBop.cameBack() }
            default: break
            }
        }
        .onDisappear { firstOpen.leftBopPage() }
    }
}

/// Puts the short link on the clipboard and says so to VoiceOver; the caller shows "Copied" where it was tapped.
@MainActor private func copy(_ passOn: PassOn) {
    UIPasteboard.general.string = passOn.clipboardText
    AccessibilityNotification.Announcement(String(localized: Texts.copied)).post()
}

/// boppin.de's `.cover`: the sleeve, with the record half out behind it and the cover as its label. A tap copies the
/// link and slides the record further out, turning fast, or back. After a landing it slips out with a bounce, from the
/// page's first frame, on the turntable it took over (`RecordHandOver`).
private struct CoverAndRecord: View {
    let bop: Bop
    let passOn: PassOn
    let landing: Bool
    @Binding var shown: Image?
    @State private var spinning = false
    @State private var copies = 0
    // Slides out from behind the sleeve as on boppin.de, except in a Screens run and after a landing.
    @State private var recordOut: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(RecordHandOver.self) private var handOver: RecordHandOver?
    @Environment(Covers.self) private var covers: Covers?

    init(bop: Bop, passOn: PassOn, landing: Bool, shown: Binding<Image?>) {
        self.bop = bop
        self.passOn = passOn
        self.landing = landing
        _shown = shown
        _recordOut = State(initialValue: BuildSettings.main.screensRun || landing)
    }

    var body: some View {
        // Loading since the bop's answer after a landing, so the cover shows from the page's first frame, not after the
        // push. Meanwhile, and once its tries failed, the drawn record shows. A Screens run shows the drawn record
        // alone: covers come from the music apps' servers, not the stand-in, and a UI test waiting for one failed
        // whenever the runner's connection did.
        let art = BuildSettings.main.screensRun ? nil : covers?.image(bop.cover)
        GeometryReader { geometry in
            let side = geometry.size.width
            let inSleeve = PasteScreenLayout.fullyIn(PasteScreenLayout.Square(x: 0, y: 0, side: side))
            let record = inSleeve.diameter
            ZStack(alignment: .topLeading) {
                let face = TurningRecord(playing: spinning, label: art, turntable: landing ? handOver?.turntable : nil)
                Group {
                    if landing, let handOver {
                        LandingRecord(handOver: handOver, record: face)
                    } else {
                        face
                    }
                }
                .frame(width: record, height: record)
                .offset(
                    x: inSleeve.x + record
                        * (spinning ? Look.Measures.recordOutTapped : recordOut ? PasteScreenLayout.halfOutShare : 0),
                    y: inSleeve.y
                )
                .allowsHitTesting(false)
                Sleeve(art: art)
                    .frame(width: side, height: side)
            }
            .copiedFlash(after: copies, place: .overSleeve)
            .contentShape(Rectangle())
            .onTapGesture(perform: tapped)
            .offset(x: -side * Look.Measures.sleeveLeftOfMiddle)
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(bop.album.map { Texts.coverOf(album: $0) } ?? Texts.coverArtFor(song: bop.title))
        .accessibilityAddTraits(.isImage)
        .accessibilityAction(named: Text(Texts.copyLink), tapped)
        .accessibilityHidden(bop.cover == nil)
        .task(id: art != nil) { shown = art }
        .containerRelativeFrame(.horizontal) { width, _ in CGFloat(PasteScreenLayout.sleeveSide(width: Double(width))) }
        .onAppear {
            covers?.loadAnew(bop.cover, for: .sleeve)
            withAnimation(
                reduceMotion
                    ? nil : Look.Curves.move.animation(duration: Look.Times.slideOut).delay(Look.Times.slideOutDelay)
            ) {
                recordOut = true
            }
        }
    }

    private func tapped() {
        copy(passOn)
        withAnimation(reduceMotion ? nil : Look.Curves.move.animation(duration: Look.Times.tap)) { spinning.toggle() }
        copies += 1
    }
}

/// boppin.de's `.art`, or `.noart`'s drawn record when the bop has no cover or it hasn't loaded: boppin's
/// missing-cover drawing, which a Screens run's Suggestions show too.
struct Sleeve: View {
    let art: Image?

    var body: some View {
        Look.Colours.sleeve
            .aspectRatio(1, contentMode: .fit)
            .overlay {
                if let art {
                    art.resizable().scaledToFill()
                } else {
                    GeometryReader { geometry in
                        let side = min(geometry.size.width, geometry.size.height)
                        ZStack {
                            Circle().fill(Look.Colours.emptySleeveRecord).frame(width: side * Look.EmptySleeve.record)
                            Circle().fill(Look.Colours.emptySleeveLabel).frame(width: side * Look.EmptySleeve.label)
                            Circle().fill(Look.Colours.emptySleeveRecord).frame(width: side * Look.EmptySleeve.spindle)
                        }
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                    }
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: Look.Measures.sleeveRadius))
    }
}

/// A music app's row: its mark and name, and an arrow for a real link or a magnifier for a search link. A tap opens
/// the link, in the music app when it claims the address.
private struct MusicAppRow: View {
    let link: MusicAppLink
    @ScaledMetric(relativeTo: .body) private var mark: CGFloat = Look.Measures.musicAppMark
    @Environment(\.dynamicTypeSize) private var textSize
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(FirstOpen.self) private var firstOpen

    var body: some View {
        Link(destination: link.url) {
            Group {
                // At the accessibility text sizes the name gets a line of its own under the mark and the arrow:
                // beside them, "SoundCloud" breaks mid-word.
                if textSize.isAccessibilitySize {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            markView
                            Spacer()
                            arrow
                        }
                        name
                    }
                } else {
                    HStack(spacing: Look.Measures.musicAppGap) {
                        markView
                        name.frame(maxWidth: .infinity, alignment: .leading)
                        arrow
                    }
                }
            }
            .padding(.leading, Look.Measures.musicAppPaddingLeading)
            .padding(.trailing, Look.Measures.musicAppPaddingTrailing)
            .padding(.vertical, textSize.isAccessibilitySize ? 12 : 0)
            .frame(minHeight: Look.Measures.musicAppRow)
            .contentShape(RoundedRectangle(cornerRadius: Look.Measures.musicAppRadius))
            .overlay(
                RoundedRectangle(cornerRadius: Look.Measures.musicAppRadius).strokeBorder(Look.Colours.musicAppEdge))
        }
        .buttonStyle(RowStyle(radius: Look.Measures.musicAppRadius))
        .accessibilityLabel(link.real ? Texts.openIn(link.name) : Texts.searchIn(link.name))
        // A Link opens through this action, so the tap is seen without taking the link's trait from VoiceOver.
        .environment(
            \.openURL,
            OpenURLAction { url in
                firstOpen.opened(MusicApp(id: link.id, name: link.name))
                return .systemAction(BuildSettings.main.musicAppLink(url))
            })
    }

    private var markView: some View {
        MusicAppMark(id: link.id, name: link.name, size: min(mark, MusicAppMark.largest))
    }

    private var name: some View {
        Text(link.name).scaledFont(size: Look.Measures.musicAppText, weight: .semibold, relativeTo: .body)
    }

    /// The magnifier giving way to the real link's arrow is boppin.de's.
    private var arrow: some View {
        ZStack {
            if link.real {
                endMark("arrow.up.right")
                    .transition(
                        reduceMotion ? .opacity : .opacity.combined(with: .scale(scale: Look.Measures.endMarkFadeScale))
                    )
            } else {
                endMark("magnifyingglass").transition(.identity)
            }
        }
        .animation(.easeOut(duration: Look.Times.realLinkFade), value: link.real)
    }

    private func endMark(_ symbol: String) -> some View {
        Image(systemName: symbol)
            .scaledFont(size: Look.Measures.endMark, weight: .semibold, relativeTo: .body)
            .foregroundStyle(.muted)
    }
}

/// The music app's mark from the asset catalog, or for a music app this build has none for, such as one a newer
/// Worker added, a neutral round mark with its initial: the music app shows with no app release.
struct MusicAppMark: View {
    /// A mark grown with the text stops here: past it, it takes the name's room and tells no more.
    static let largest: CGFloat = 44

    let id: String
    let name: String
    let size: CGFloat

    var body: some View {
        Group {
            if UIImage(named: "MusicApps/\(id)") != nil {
                Image("MusicApps/\(id)").resizable().scaledToFit()
            } else {
                // The initial is a symbol, not text: text would be read and audited as its own element, at a size
                // set by the mark's, not the person's.
                Circle()
                    .fill(Look.Colours.unknownMark)
                    .overlay(Image(systemName: initialSymbol).resizable().scaledToFit().fontWeight(.medium))
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }

    /// SF Symbols has a circled letter for each from a to z; any other first character gets a circled question mark.
    private var initialSymbol: String {
        guard let first = name.lowercased().first, first.isASCII, first.isLetter else { return "questionmark.circle" }
        return "\(first).circle"
    }
}

/// boppin.de's `.more`: a dashed row, not a button of the list, with the marks of what it holds and how many, that
/// opens in place.
private struct MoreMusicApps: View {
    let links: [MusicAppLink]
    @State private var open = false
    @ScaledMetric(relativeTo: .body) private var mark: CGFloat = Look.Measures.moreAppsMark
    @Environment(\.dynamicTypeSize) private var textSize
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private static let marksShown = 4
    // TIDAL's Design Guidelines forbid overlapping its diamond, so the next music app's mark takes its place.
    private static let neverStacked: Set<String> = ["tidal"]

    var body: some View {
        VStack(spacing: Look.Measures.musicAppsGap) {
            Button {
                withAnimation(reduceMotion ? nil : .easeOut(duration: Look.Times.moreAppsChevron)) { open.toggle() }
            } label: {
                HStack(spacing: Look.Measures.moreAppsGap) {
                    // At the accessibility text sizes the marks go above the text, as in a music app's row.
                    let marksAndText =
                        textSize.isAccessibilitySize
                        ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
                        : AnyLayout(HStackLayout(spacing: Look.Measures.moreAppsGap))
                    marksAndText {
                        HStack(spacing: -Look.Measures.moreAppsMarkOverlap) {
                            ForEach(
                                links.filter { !Self.neverStacked.contains($0.id) }.prefix(Self.marksShown), id: \.id
                            ) { link in
                                MusicAppMark(id: link.id, name: link.name, size: min(mark, MusicAppMark.largest))
                                    // The ring, as boppin.de's shadow is: it takes no room.
                                    .background(Circle().fill(Look.Colours.bg).padding(-Look.Measures.moreAppsMarkRing))
                            }
                        }
                        .padding(.leading, Look.Measures.moreAppsStackInset)
                        Text(Texts.moreMusicApps)
                            .scaledFont(size: Look.Measures.moreAppsText, weight: .medium, relativeTo: .body)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    Text(links.count, format: .number)
                        .scaledFont(size: Look.Measures.moreAppsCount, relativeTo: .subheadline)
                        .foregroundStyle(.muted)
                    Image(systemName: "chevron.down")
                        .scaledFont(size: Look.Measures.moreAppsChevron, weight: .semibold, relativeTo: .subheadline)
                        .foregroundStyle(.muted)
                        .rotationEffect(.degrees(open ? 180 : 0))
                }
                .padding(.leading, Look.Measures.musicAppPaddingLeading)
                .padding(.trailing, Look.Measures.musicAppPaddingTrailing)
                .padding(.vertical, textSize.isAccessibilitySize ? 12 : 0)
                .frame(minHeight: Look.Measures.moreApps)
                .contentShape(RoundedRectangle(cornerRadius: Look.Measures.musicAppRadius))
                .overlay(
                    RoundedRectangle(cornerRadius: Look.Measures.musicAppRadius).strokeBorder(
                        Look.Colours.musicAppEdge,
                        style: StrokeStyle(
                            lineWidth: 1, dash: [Look.Measures.moreAppsDash, Look.Measures.moreAppsDashGap])
                    )
                )
            }
            .buttonStyle(RowStyle(radius: Look.Measures.musicAppRadius))
            .accessibilityLabel(Text(Texts.moreMusicApps))
            // A <details> on boppin.de, which says whether it is open; a button doesn't on its own.
            .accessibilityValue(
                Text(verbatim: "\(links.count), \(String(localized: open ? Texts.expanded : Texts.collapsed))"))
            if open {
                ForEach(links, id: \.id) { MusicAppRow(link: $0) }
            }
        }
    }
}

/// boppin.de's `.foot`, with How to share. Links out open in the browser, never in the app.
private struct BopPageFooter: View {
    @State private var howToShare = false

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 6) { links }
            VStack(spacing: 0) { links }
        }
        .scaledFont(size: Look.Measures.footerText, relativeTo: .footnote)
        .foregroundStyle(.muted)
        .frame(maxWidth: .infinity)
        .padding(.bottom, Look.Measures.footerBottom)
        .howToShare(isPresented: $howToShare)
    }

    @ViewBuilder private var links: some View {
        Button {
            howToShare = true
        } label: {
            footerLink(Texts.howToShare)
        }
        Link(destination: Boppin.privacy) {
            footerLink(Texts.privacyLink)
        }
    }

    private func footerLink(_ text: LocalizedStringResource) -> some View {
        Text(text)
            .underline()
            .padding(.horizontal, Look.Measures.footerLinkPadding)
            .frame(minHeight: Look.Measures.footerLink)
    }
}

/// Copy puts the short link on the clipboard; Share hands the system share sheet the short link alone, its header
/// naming the song beside boppin's record, with the cover once it has loaded.
private struct PassOnButtons: View {
    let passOn: PassOn
    let cover: Image?
    let copyFilled: Bool
    @State private var copies = 0

    var body: some View {
        HStack(spacing: Look.Measures.roundButtonGap) {
            Button(action: tapped) {
                RoundFace(symbol: "doc.on.doc", filled: copyFilled)
            }
            .accessibilityLabel(Text(Texts.copyLink))
            .copiedFlash(after: copies, place: .aboveCopy)
            share
                .accessibilityLabel(Text(Texts.share))
        }
    }

    // Given a preview, the sheet names the song at once. Without one, Apple's docs say, it fetches the link for a
    // header, which waits on the network. Messages sends the preview as it is, never boppin.de's, so a chat shows
    // the cover only if it is in there. The record stands in for a cover not loaded, or none: one ShareLink either
    // way, as a second one in its place when the cover lands could close a sheet already open.
    private var share: some View {
        let record = ShareSheetRecord.picture.map(Image.init(uiImage:)) ?? Image(systemName: "link")
        return ShareLink(item: passOn.link, preview: SharePreview(passOn.header, image: cover ?? record, icon: record))
        {
            RoundFace(symbol: "square.and.arrow.up", filled: false)
        }
    }

    private func tapped() {
        copy(passOn)
        copies += 1
    }
}

private enum CopiedPlace {
    case overSleeve, aboveCopy
}

/// "Copied" for a moment after each copy; a copy while it shows starts the moment again.
private struct CopiedFlash: ViewModifier {
    let copies: Int
    let place: CopiedPlace
    @State private var shown = false

    func body(content: Content) -> some View {
        content
            .overlay(alignment: place == .overSleeve ? .bottom : .top) {
                if shown {
                    switch place {
                    case .overSleeve:
                        CopiedBubble().offset(y: -Look.Measures.copiedAboveSleeve)
                    case .aboveCopy:
                        CopiedBubble().alignmentGuide(.top) { $0[.bottom] + Look.Measures.copiedAboveCopy }
                    }
                }
            }
            .task(id: copies) {
                guard copies > 0 else { return }
                withAnimation(.easeOut(duration: Look.Times.copiedIn)) { shown = true }
                try? await Task.sleep(for: .seconds(Look.Times.copied))
                guard !Task.isCancelled else { return }
                withAnimation { shown = false }
            }
    }
}

extension View {
    fileprivate func copiedFlash(after copies: Int, place: CopiedPlace) -> some View {
        modifier(CopiedFlash(copies: copies, place: place))
    }
}

private struct CopiedBubble: View {
    var body: some View {
        Text(Texts.copied)
            .scaledFont(size: Look.Measures.copiedText, weight: .semibold, relativeTo: .subheadline)
            .foregroundStyle(Look.Colours.bg)
            .padding(.horizontal, Look.Measures.copiedPaddingHorizontal)
            .padding(.vertical, Look.Measures.copiedPaddingVertical)
            .background(Capsule().fill(Look.Colours.fg))
            .fixedSize()
            .transition(.opacity.combined(with: .offset(y: Look.Measures.copiedRise)))
            .accessibilityHidden(true)
    }
}

/// boppin.de's `.round` button, and `.round.filled`.
private struct RoundFace: View {
    let symbol: String
    let filled: Bool

    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: Look.Measures.roundButtonIcon, weight: .medium))
            .frame(width: Look.Measures.roundButton, height: Look.Measures.roundButton)
            .foregroundStyle(filled ? Look.Colours.bg : Look.Colours.fg)
            .background(Circle().fill(filled ? Look.Colours.fg : Color.clear))
            .overlay(
                Circle().strokeBorder(
                    filled ? Look.Colours.fg : Look.Colours.roundButtonEdge, lineWidth: Look.Measures.roundButtonEdge))
    }
}
