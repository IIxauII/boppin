import BoppinKit
import SwiftUI
import UIKit

struct BopPage: View {
    @State private var liveBop: LiveBop
    let maker: Bool
    let landing: Bool
    let moreAppsOpen: Bool
    @State private var shownCover: Image?
    @Environment(SavedMusicApp.self) private var saved
    @Environment(FirstOpen.self) private var firstOpen
    @Environment(\.dynamicTypeSize) private var textSize
    @Environment(\.scenePhase) private var scenePhase

    init(
        bop: Bop, looking: Bool, askedAt: LiveBop.Clock, maker: Bool, landing: Bool = false, moreAppsOpen: Bool = false
    ) {
        let api = BoppinAPI(base: BuildSettings.main.apiBase)
        self.init(
            liveBop: LiveBop(bop, looking: looking, api: api, clock: askedAt), maker: maker, landing: landing,
            moreAppsOpen: moreAppsOpen)
    }

    init(liveBop: LiveBop, maker: Bool, landing: Bool = false, moreAppsOpen: Bool = false) {
        _liveBop = State(initialValue: liveBop)
        self.maker = maker
        self.landing = landing
        self.moreAppsOpen = moreAppsOpen
    }

    var body: some View {
        let bop = liveBop.bop
        let passOn = PassOn(bop)
        let order = MusicAppOrder(bop, saved: saved.id)
        let meta =
            textSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.Measures.roundButtonsLeading))
            : AnyLayout(HStackLayout(spacing: Look.Measures.roundButtonsLeading))
        ScrollView {
            VStack(spacing: 0) {
                CoverAndRecord(bop: bop, passOn: passOn, landing: landing, shown: $shownCover)
                    .padding(.bottom, Look.Measures.bopPageGap)
                    .zIndex(1)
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
                            MoreMusicApps(links: order.more, marks: order.marksOnMore, initiallyOpen: moreAppsOpen)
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
        // Initially too: a wait that ends while boppin is in the background makes the page there.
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

@MainActor private func copy(_ passOn: PassOn) {
    UIPasteboard.general.string = passOn.clipboardText
    AccessibilityNotification.Announcement(String(localized: Texts.copied)).post()
}

private struct CoverAndRecord: View {
    let bop: Bop
    let passOn: PassOn
    let landing: Bool
    @Binding var shown: Image?
    @State private var spinning = false
    @State private var copies = 0
    @State private var recordOut: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.locale) private var locale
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
        // Covers come from the music apps' servers, not the stand-in, so a UI test waiting for one failed whenever the
        // runner's connection did.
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
            .copiedFlash(after: copies, place: .belowSleeve)
            .contentShape(Rectangle())
            .onTapGesture(perform: tapped)
            .offset(x: -side * Look.Measures.sleeveLeftOfMiddle)
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(
            bop.album.map { Texts.coverOf(album: $0, locale: locale) }
                ?? Texts.coverArtFor(song: bop.title, locale: locale)
        )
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

private struct MusicAppRow: View {
    let link: MusicAppLink
    @ScaledMetric(relativeTo: .body) private var mark: CGFloat = Look.Measures.musicAppMark
    @Environment(\.dynamicTypeSize) private var textSize
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.locale) private var locale
    @Environment(FirstOpen.self) private var firstOpen

    var body: some View {
        Link(destination: link.url) {
            Group {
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
        .accessibilityLabel(
            link.real ? Texts.openIn(link.name, locale: locale) : Texts.searchIn(link.name, locale: locale)
        )
        // A Link opens through this action, so the tap is seen without taking the link's trait from VoiceOver.
        .environment(
            \.openURL,
            OpenURLAction { url in
                firstOpen.opened(MusicApp(id: link.id, name: link.name))
                UIApplication.shared.openMusicAppLink(url)
                return .handled
            })
    }

    private var markView: some View {
        MusicAppMark(id: link.id, name: link.name, size: min(mark, MusicAppMark.largest))
    }

    private var name: some View {
        Text(link.name).scaledFont(size: Look.Measures.musicAppText, weight: .semibold, relativeTo: .body)
    }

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

struct MusicAppMark: View {
    static let largest: CGFloat = 44

    let id: String
    let name: String
    let size: CGFloat

    var body: some View {
        Group {
            if UIImage(named: "MusicApps/\(id)") != nil {
                Image("MusicApps/\(id)").resizable().scaledToFit()
            } else {
                // A symbol, not text: text would be read and audited as its own element, at a size set by the mark's,
                // not the person's.
                Circle()
                    .fill(Look.Colours.unknownMark)
                    .overlay(Image(systemName: initialSymbol).resizable().scaledToFit().fontWeight(.medium))
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }

    private var initialSymbol: String {
        guard let first = name.lowercased().first, first.isASCII, first.isLetter else { return "questionmark.circle" }
        return "\(first).circle"
    }
}

private struct MoreMusicApps: View {
    let links: [MusicAppLink]
    let marks: [MusicAppLink]
    @State private var open: Bool
    @ScaledMetric(relativeTo: .body) private var mark: CGFloat = Look.Measures.moreAppsMark
    @Environment(\.dynamicTypeSize) private var textSize
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.locale) private var locale

    init(links: [MusicAppLink], marks: [MusicAppLink], initiallyOpen: Bool = false) {
        self.links = links
        self.marks = marks
        _open = State(initialValue: initiallyOpen)
    }

    var body: some View {
        VStack(spacing: Look.Measures.musicAppsGap) {
            Button {
                withAnimation(reduceMotion ? nil : .easeOut(duration: Look.Times.moreAppsChevron)) { open.toggle() }
            } label: {
                HStack(spacing: Look.Measures.moreAppsGap) {
                    let marksAndText =
                        textSize.isAccessibilitySize
                        ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
                        : AnyLayout(HStackLayout(spacing: Look.Measures.moreAppsGap))
                    marksAndText {
                        HStack(spacing: -Look.Measures.moreAppsMarkOverlap) {
                            ForEach(marks, id: \.id) { link in
                                MusicAppMark(id: link.id, name: link.name, size: min(mark, MusicAppMark.largest))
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
            .accessibilityValue(
                Text(
                    verbatim:
                        "\(links.count), \(Texts.localized(open ? Texts.expanded : Texts.collapsed, locale: locale))"))
            if open {
                ForEach(links, id: \.id) { MusicAppRow(link: $0) }
            }
        }
    }
}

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

    // Without a preview the sheet fetches the link for its header, and a chat in Messages shows no cover.
    private var share: some View {
        let record = ShareSheetRecord.picture.map(Image.init(uiImage:)) ?? Image(systemName: "link")
        // One ShareLink, cover or not: a second one in its place when the cover loads could close a sheet already open.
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
    case belowSleeve, aboveCopy
}

private struct CopiedFlash: ViewModifier {
    let copies: Int
    let place: CopiedPlace
    @State private var shown = false

    func body(content: Content) -> some View {
        content
            .overlay(alignment: place == .belowSleeve ? .bottom : .top) {
                if shown {
                    switch place {
                    case .belowSleeve:
                        CopiedBubble().alignmentGuide(.bottom) { $0[.top] - Look.Measures.copiedBelowSleeve }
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
