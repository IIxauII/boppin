import BoppinKit
import SwiftUI
import UIKit

/// A bop's page, as boppin.de's: the cover with the record behind it, the title across, the artist and the album
/// beside Copy and Share, then the music apps, the Saved music app first, cut at `shown`, the rest behind More apps.
/// While a look runs, each real link replaces its search link as it is found.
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
    @Environment(\.dynamicTypeSize) private var textSize

    init(bop: Bop, looking: Bool, maker: Bool, landing: Bool = false) {
        self.init(liveBop: LiveBop(bop, looking: looking, api: BoppinAPI(base: BuildSettings.main.apiBase)), maker: maker, landing: landing)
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
        let meta = textSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 14))
            : AnyLayout(HStackLayout(spacing: 14))
        ScrollView {
            VStack(spacing: 0) {
                CoverAndRecord(bop: bop, passOn: passOn, landing: landing, shown: $shownCover)
                    .padding(.bottom, 28)
                VStack(alignment: .leading, spacing: 0) {
                    Text(bop.title)
                        .scaledFont(size: 34, weight: .bold, relativeTo: .largeTitle)
                        .tracking(-1.2)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityAddTraits(.isHeader)
                    meta {
                        VStack(alignment: .leading, spacing: 4) {
                            if !bop.artist.isEmpty {
                                Text(bop.artist).scaledFont(size: 19, relativeTo: .title3)
                            }
                            if let album = bop.album {
                                Text(album).scaledFont(size: 15, relativeTo: .subheadline).foregroundStyle(.muted)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        PassOnButtons(passOn: passOn, cover: shownCover, copyFilled: maker)
                    }
                    .padding(.top, 8)
                    .padding(.bottom, 20)
                    Divider()
                    VStack(spacing: 8) {
                        ForEach(order.shown, id: \.id) { MusicAppRow(link: $0) }
                        if !order.more.isEmpty {
                            MoreMusicApps(links: order.more)
                        }
                    }
                    .padding(.top, 20)
                    .accessibilityElement(children: .contain)
                    .accessibilityLabel(Text(Texts.listenOn))
                }
                BopPageFooter()
                    .padding(.top, 28)
            }
            .padding(.horizontal, 20)
            .padding(.top, 28)
            .frame(maxWidth: 468)
            .frame(maxWidth: .infinity)
        }
        .safeAreaInset(edge: .bottom) {
            NextTimeCard().frame(maxWidth: 468)
        }
        .navigationBarTitleDisplayMode(.inline)
        .task { await liveBop.listen() }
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
        RetryingCover(url: bop.cover) { loaded in
            // Loading since the bop's answer, so the cover shows from the page's first frame, not after the push.
            let art = loaded ?? (landing && !BuildSettings.main.screensRun ? covers?.image(bop.cover) : nil)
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
                    .offset(x: inSleeve.x + record * (spinning ? 0.42 : recordOut ? PasteScreenLayout.halfOutShare : 0), y: inSleeve.y)
                    .allowsHitTesting(false)
                    Sleeve(art: art)
                        .frame(width: side, height: side)
                }
                .copiedFlash(after: copies, alignment: .bottom, y: -14)
                .contentShape(Rectangle())
                .onTapGesture(perform: tapped)
                .offset(x: -side * 0.1)
            }
            .aspectRatio(1, contentMode: .fit)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(bop.album.map { Texts.coverOf(album: $0) } ?? Texts.coverArtFor(song: bop.title))
            .accessibilityAddTraits(.isImage)
            .accessibilityAction(named: Text(Texts.copyLink), tapped)
            .accessibilityHidden(bop.cover == nil)
            .task(id: art != nil) { shown = art }
        }
        .containerRelativeFrame(.horizontal) { width, _ in CGFloat(PasteScreenLayout.sleeveSide(width: Double(width))) }
        .onAppear {
            if landing { covers?.load(bop.cover) }
            withAnimation(reduceMotion ? nil : .timingCurve(0.2, 0.8, 0.2, 1, duration: 0.9).delay(0.15)) { recordOut = true }
        }
    }

    private func tapped() {
        copy(passOn)
        withAnimation(.timingCurve(0.2, 0.8, 0.2, 1, duration: 0.5)) { spinning.toggle() }
        copies += 1
    }
}

/// The cover from the music app's server, `nil` until it lands. `AsyncImage` asks once: a load that fails, as when the
/// server breaks off the TLS handshake, would leave the cover missing until the page opens again. It is asked again,
/// a few times, a little apart. A Screens run shows the drawn record alone: covers come from the music apps' servers,
/// not the stand-in, and a UI test waiting for one failed whenever the runner's connection did.
private struct RetryingCover<Content: View>: View {
    let url: URL?
    @ViewBuilder let content: (Image?) -> Content
    @State private var attempt = 0
    private let attempts = 4

    var body: some View {
        if BuildSettings.main.screensRun {
            content(nil)
        } else {
            loading
        }
    }

    private var loading: some View {
        AsyncImage(url: url) { phase in
            content(phase.image)
                .task(id: phase.error != nil) {
                    guard phase.error != nil, attempt < attempts - 1 else { return }
                    try? await Task.sleep(for: .seconds(2))
                    guard !Task.isCancelled else { return }
                    attempt += 1
                }
        }
        // A new identity is a new AsyncImage, which loads again.
        .id(attempt)
    }
}

/// boppin.de's `.art`, or `.noart`'s drawn record when the bop has no cover or it hasn't loaded: boppin's
/// missing-cover drawing, which a Screens run's Suggestions show too.
struct Sleeve: View {
    let art: Image?

    var body: some View {
        Color.sleeve
            .aspectRatio(1, contentMode: .fit)
            .overlay {
                if let art {
                    art.resizable().scaledToFill()
                } else {
                    GeometryReader { geometry in
                        let side = min(geometry.size.width, geometry.size.height)
                        ZStack {
                            Circle().fill(Color.vinyl).frame(width: side * 0.84)
                            Circle().fill(Color.white).frame(width: side * 0.6)
                            Circle().fill(Color.vinyl).frame(width: side * 0.052)
                        }
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                    }
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: 4))
    }
}

/// A music app's row: its mark and name, and an arrow for a real link or a magnifier for a search link. A tap opens
/// the link, in the music app when it claims the address.
private struct MusicAppRow: View {
    let link: MusicAppLink
    @ScaledMetric(relativeTo: .body) private var mark: CGFloat = 24
    @Environment(\.dynamicTypeSize) private var textSize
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
                    HStack(spacing: 14) {
                        markView
                        name.frame(maxWidth: .infinity, alignment: .leading)
                        arrow
                    }
                }
            }
            .padding(.leading, 14)
            .padding(.trailing, 16)
            .padding(.vertical, textSize.isAccessibilitySize ? 12 : 0)
            .frame(minHeight: 56)
            .contentShape(RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color.lineStrong))
        }
        .foregroundStyle(.primary)
        .accessibilityLabel(link.real ? Texts.openIn(link.name) : Texts.searchIn(link.name))
        // A Link opens through this action, so the tap is seen without taking the link's trait from VoiceOver.
        .environment(\.openURL, OpenURLAction { url in
            firstOpen.opened(MusicApp(id: link.id, name: link.name))
            return .systemAction(BuildSettings.main.musicAppLink(url))
        })
    }

    private var markView: some View {
        MusicAppMark(id: link.id, name: link.name, size: min(mark, MusicAppMark.largest))
    }

    private var name: some View {
        Text(link.name).scaledFont(size: 17, weight: .semibold, relativeTo: .body)
    }

    private var arrow: some View {
        Image(systemName: link.real ? "arrow.up.right" : "magnifyingglass")
            .scaledFont(size: 15, weight: .semibold, relativeTo: .body)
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
                    .fill(Color.primary.opacity(0.08))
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
    @ScaledMetric(relativeTo: .body) private var mark: CGFloat = 22
    @Environment(\.dynamicTypeSize) private var textSize

    private static let marksShown = 4
    // TIDAL's Design Guidelines forbid overlapping its diamond, so the next music app's mark takes its place.
    private static let neverStacked: Set<String> = ["tidal"]

    var body: some View {
        VStack(spacing: 8) {
            Button {
                withAnimation(.easeOut(duration: 0.2)) { open.toggle() }
            } label: {
                HStack(spacing: 12) {
                    // At the accessibility text sizes the marks go above the text, as in a music app's row.
                    let marksAndText = textSize.isAccessibilitySize
                        ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
                        : AnyLayout(HStackLayout(spacing: 12))
                    marksAndText {
                        HStack(spacing: -6) {
                            ForEach(links.filter { !Self.neverStacked.contains($0.id) }.prefix(Self.marksShown), id: \.id) { link in
                                MusicAppMark(id: link.id, name: link.name, size: min(mark, MusicAppMark.largest))
                                    .background(Circle().fill(Color(uiColor: .systemBackground)))
                                    .padding(2)
                                    .background(Circle().fill(Color(uiColor: .systemBackground)))
                            }
                        }
                        .padding(.leading, 4)
                        Text(Texts.moreMusicApps)
                            .scaledFont(size: 16, weight: .medium, relativeTo: .body)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    Text(links.count, format: .number)
                        .scaledFont(size: 14, relativeTo: .subheadline)
                        .foregroundStyle(.muted)
                    Image(systemName: "chevron.down")
                        .scaledFont(size: 14, weight: .semibold, relativeTo: .subheadline)
                        .foregroundStyle(.muted)
                        .rotationEffect(.degrees(open ? 180 : 0))
                }
                .padding(.leading, 14)
                .padding(.trailing, 16)
                .padding(.vertical, textSize.isAccessibilitySize ? 12 : 0)
                .frame(minHeight: 52)
                .contentShape(RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color.lineStrong, style: StrokeStyle(lineWidth: 1, dash: [4, 3])))
            }
            .foregroundStyle(.primary)
            .accessibilityLabel(Text(Texts.moreMusicApps))
            // A <details> on boppin.de, which says whether it is open; a button doesn't on its own.
            .accessibilityValue(Text(verbatim: "\(links.count), \(String(localized: open ? Texts.expanded : Texts.collapsed))"))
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
        .scaledFont(size: 13, relativeTo: .footnote)
        .foregroundStyle(.muted)
        .frame(maxWidth: .infinity)
        .padding(.bottom, 14)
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
            .padding(.horizontal, 8)
            .frame(minHeight: 44)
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
        HStack(spacing: 8) {
            Button(action: tapped) {
                RoundFace(symbol: "doc.on.doc", filled: copyFilled)
            }
            .accessibilityLabel(Text(Texts.copyLink))
            .copiedFlash(after: copies, alignment: .top, y: -40)
            share
                .accessibilityLabel(Text(Texts.share))
        }
    }

    // Given a preview, the sheet names the song at once. Without one, Apple's docs say, it fetches the link for a
    // header, which waits on the network. Messages sends the preview as it is, never boppin.de's, so a chat shows
    // the cover only if it is in there.
    @ViewBuilder private var share: some View {
        let record = ShareSheetRecord.picture.map(Image.init(uiImage:)) ?? Image(systemName: "link")
        if let cover {
            ShareLink(item: passOn.link, preview: SharePreview(passOn.header, image: cover, icon: record)) { shareFace }
        } else {
            ShareLink(item: passOn.link, preview: SharePreview(passOn.header, icon: record)) { shareFace }
        }
    }

    private var shareFace: some View {
        RoundFace(symbol: "square.and.arrow.up", filled: false)
    }

    private func tapped() {
        copy(passOn)
        copies += 1
    }
}

/// "Copied" for a moment after each copy; a copy while it shows starts the moment again.
private struct CopiedFlash: ViewModifier {
    let copies: Int
    let alignment: Alignment
    let y: CGFloat
    @State private var shown = false

    func body(content: Content) -> some View {
        content
            .overlay(alignment: alignment) {
                if shown {
                    CopiedBubble().offset(y: y)
                }
            }
            .task(id: copies) {
                guard copies > 0 else { return }
                withAnimation(.easeOut(duration: 0.2)) { shown = true }
                try? await Task.sleep(for: .seconds(1.6))
                guard !Task.isCancelled else { return }
                withAnimation { shown = false }
            }
    }
}

private extension View {
    func copiedFlash(after copies: Int, alignment: Alignment, y: CGFloat) -> some View {
        modifier(CopiedFlash(copies: copies, alignment: alignment, y: y))
    }
}

private struct CopiedBubble: View {
    var body: some View {
        Text(Texts.copied)
            .scaledFont(size: 14, weight: .semibold, relativeTo: .subheadline)
            .foregroundStyle(Color(uiColor: .systemBackground))
            .padding(.horizontal, 14)
            .padding(.vertical, 7)
            .background(Capsule().fill(Color.primary))
            .fixedSize()
            .transition(.opacity.combined(with: .offset(y: 6)))
            .accessibilityHidden(true)
    }
}

/// boppin.de's `.round` button, and `.round.filled`.
private struct RoundFace: View {
    let symbol: String
    let filled: Bool

    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: 18, weight: .medium))
            .frame(width: 48, height: 48)
            .foregroundStyle(filled ? Color(uiColor: .systemBackground) : .primary)
            .background(Circle().fill(filled ? Color.primary : .clear))
            .overlay(Circle().strokeBorder(filled ? Color.primary : Color.lineStrong))
    }
}

extension Color {
    /// boppin.de's `--line-strong`.
    static let lineStrong = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 1, alpha: 0.32) : UIColor(white: 0, alpha: 0.28) })
    /// boppin.de's `--sleeve`, behind a cover.
    static let sleeve = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 0x16 / 255, alpha: 1) : UIColor(white: 0xF2 / 255, alpha: 1) })
}
