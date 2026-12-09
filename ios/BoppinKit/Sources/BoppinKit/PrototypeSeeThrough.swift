#if canImport(UIKit)
import LinkPresentation
import Synchronization
import SwiftUI
import UIKit

/// PROTOTYPE for #242, never merged: does a see-through, full-screen share entry hold on iOS 26 and 27?
/// Every throwaway extension (`../../../PrototypeTop/` and its siblings) has this one view controller as its
/// screen; they differ only in their `Info.plist`: which kind of extension, and where the full-screen key sits.
/// It keeps its own view clear, draws the small card picked in #236 at the bottom, and tells the run's helper
/// (`../../../../tools/prototype-see-through/helper.mjs`) how iOS presented it.
public enum SeeThrough {
    static let helper = "http://localhost:8788"

    /// What the shared address asks of one run, as `name=value` pairs in it: the UI test shares the helper's
    /// page with them in its address.
    struct Asks {
        /// How long the answer is held, in milliseconds: the stand-in answers at once, boppin.de doesn't.
        var holdMilliseconds = 0
        /// The workaround other developers report for iOS 26's white sheet: every superview made clear.
        var clearsSuperviews = false
        /// Whether boppin's own dimming stays under the Second share sheet.
        var keepsDim = false
        /// What the Second share sheet's header names: `none` (the link alone, as today), `title`, or `both`.
        var header = "both"
        /// What lies between the card and the music app, whose own share sheet stays open under a full-screen
        /// extension: `dim` (a quarter black, as drawn in #236), `dark` (half black), `blur`, or `none`.
        var scrim = "dim"
        /// Whether the card is as tall as the music app's half-height share sheet, to cover it.
        var tallCard = false
        /// The stand-in's answer to give, such as `paste/v1/bops/not-a-song`.
        var named: String?

        init() {}

        init(shared: String) {
            func value(_ name: String) -> String? {
                guard let found = shared.range(of: "\(name)=[A-Za-z0-9_./-]+", options: .regularExpression) else { return nil }
                return String(shared[found].dropFirst(name.count + 1))
            }
            holdMilliseconds = value("hold").flatMap(Int.init) ?? 0
            clearsSuperviews = value("clear") == "1"
            keepsDim = value("dim") == "keep"
            header = value("header") ?? "both"
            named = value("named")
            scrim = value("scrim") ?? "dim"
            tallCard = value("card") == "tall"
        }
    }

    /// Tells the helper something, in a Screens run alone. Sent on its own, never waited for.
    static func tell(_ path: String, _ values: [String: String] = [:], body: Data? = nil) {
        guard BuildSettings.main.screensRun, var address = URLComponents(string: "\(helper)/\(path)") else { return }
        address.queryItems = values.map { URLQueryItem(name: $0.key, value: $0.value) } + [
            URLQueryItem(name: "variant", value: variant),
            URLQueryItem(name: "at", value: String(format: "%.3f", Date().timeIntervalSince1970)),
        ]
        guard let url = address.url else { return }
        var request = URLRequest(url: url)
        if let body {
            request.httpMethod = "POST"
            request.httpBody = body
        }
        URLSession.shared.dataTask(with: request).resume()
    }

    static func mark(_ step: String) {
        tell("mark", ["step": step])
    }

    /// Which throwaway extension this is, from its `Info.plist`.
    static var variant: String {
        Bundle.main.infoDictionary?["PrototypeVariant"] as? String ?? "unnamed"
    }
}

/// How long the transport holds each answer, set once the shared text is read.
private final class Hold: Sendable {
    let milliseconds = Mutex(0)
}

@MainActor @Observable
final class CardStage {
    var dimmed = false
    var cardUp = false
    var scrim = "dim"
    var tallCard = false
}

open class SeeThroughCardController: UIViewController {
    private let hold = Hold()
    private lazy var entry: ShareEntry = {
        let held = self.hold
        return ShareEntry(api: BoppinAPI(base: BuildSettings.main.apiBase, transport: { request in
            let milliseconds = held.milliseconds.withLock { $0 }
            if milliseconds > 0 { try await Task.sleep(for: .milliseconds(milliseconds)) }
            return try await URLSession.shared.data(for: request)
        }))
    }()
    private let stage = CardStage()
    private var asks = SeeThrough.Asks()
    private var appeared = false
    private var leaving = false

    open override func viewDidLoad() {
        super.viewDidLoad()
        SeeThrough.mark("loaded")
        view.backgroundColor = .clear
        view.isOpaque = false

        let screen = UIHostingController(rootView: SeeThroughScreen(
            entry: entry,
            stage: stage,
            tryAgain: { [weak self] in self?.tryAgain() },
            leave: { [weak self] how in self?.leave(by: how) }
        ))
        addChild(screen)
        screen.view.backgroundColor = .clear
        screen.view.isOpaque = false
        screen.view.frame = view.bounds
        screen.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(screen.view)
        screen.didMove(toParent: self)

        let items = extensionContext?.inputItems.compactMap { $0 as? NSExtensionItem } ?? []
        SharedText.read(items) { shared in
            Task { @MainActor in await self.bop(shared) }
        }
    }

    open override func viewIsAppearing(_ animated: Bool) {
        super.viewIsAppearing(animated)
        clearSuperviewsIfAsked()
    }

    open override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        appeared = true
        clearSuperviewsIfAsked()
        SeeThrough.mark("appeared")
        report("appeared")
        if case .handingOver = entry.state {} else {
            stage.dimmed = true
            stage.cardUp = true
        }
        Task {
            try? await Task.sleep(for: .seconds(1))
            self.report("one-second-in")
        }
        openSecondShareSheet()
    }

    private func bop(_ shared: String) async {
        asks = SeeThrough.Asks(shared: shared)
        stage.scrim = asks.scrim
        stage.tallCard = asks.tallCard
        hold.milliseconds.withLock { $0 = asks.holdMilliseconds }
        clearSuperviewsIfAsked()
        SeeThrough.mark("text-read")
        await entry.bop(asks.named.map { "https://stand-in.test/\($0)" } ?? shared)
        SeeThrough.mark("answered")
        openSecondShareSheet()
    }

    private func tryAgain() {
        SeeThrough.mark("try-again")
        Task {
            await entry.tryAgain()
            openSecondShareSheet()
        }
    }

    private func openSecondShareSheet() {
        guard appeared, !leaving, presentedViewController == nil, case .handingOver(let link) = entry.state else { return }
        stage.cardUp = false
        if !asks.keepsDim { stage.dimmed = false }

        let named: String? = switch (asks.header, entry.made) {
        case ("title", let bop?): bop.title
        case ("both", let bop?): "\(bop.title) · \(bop.artist)"
        default: nil
        }
        var item: Any = link
        if let named {
            item = LinkItem(link: link, title: named, icon: Self.recordIcon())
        }
        let sheet = UIActivityViewController(activityItems: [item], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 0, height: 0)
        sheet.completionWithItemsHandler = { [weak self] _, completed, _, _ in
            MainActor.assumeIsolated {
                SeeThrough.mark(completed ? "sheet-done" : "sheet-closed")
                self?.finish()
            }
        }
        SeeThrough.mark("sheet-presenting")
        present(sheet, animated: true) {
            SeeThrough.mark("sheet-shown")
            self.report("under-the-sheet")
        }
    }

    /// The card has no system swipe-down: it leaves by its ✕ or Close, a tap beside it, or a drag down, slides
    /// away, and only then ends the extension.
    private func leave(by how: String) {
        guard !leaving else { return }
        leaving = true
        SeeThrough.mark("leaving-by-\(how)")
        stage.cardUp = false
        stage.dimmed = false
        Task {
            try? await Task.sleep(for: .milliseconds(280))
            self.finish()
        }
    }

    private func finish() {
        SeeThrough.mark("completing")
        extensionContext?.completeRequest(returningItems: nil)
    }

    private func clearSuperviewsIfAsked() {
        guard asks.clearsSuperviews else { return }
        var each = view.superview
        while let above = each {
            above.backgroundColor = .clear
            above.isOpaque = false
            each = above.superview
        }
    }

    /// How iOS presented this view: its size against the screen's, and each view above it with its background.
    private func report(_ moment: String) {
        var views: [[String: Any]] = []
        var each: UIView? = view
        while let one = each {
            views.append([
                "class": String(describing: type(of: one)),
                "frame": NSCoder.string(for: one.frame),
                "background": one.backgroundColor.map { String(describing: $0) } ?? "none",
                "layerBackground": one.layer.backgroundColor != nil,
                "alpha": Double(one.alpha),
                "opaque": one.isOpaque,
            ])
            each = one.superview
        }
        var controllers: [String] = []
        var up: UIViewController? = self
        while let one = up {
            controllers.append(String(describing: type(of: one)))
            up = one.parent
        }
        let said: [String: Any] = [
            "moment": moment,
            "view": NSCoder.string(for: view.convert(view.bounds, to: nil)),
            "window": view.window.map { NSCoder.string(for: $0.bounds) } ?? "none",
            "windowClass": view.window.map { String(describing: type(of: $0)) } ?? "none",
            "screen": (view.window?.windowScene?.screen.bounds).map { NSCoder.string(for: $0) } ?? "none",
            "safeArea": NSCoder.string(for: view.safeAreaInsets),
            "modalPresentationStyle": modalPresentationStyle.rawValue,
            "presentingViewController": presentingViewController.map { String(describing: type(of: $0)) } ?? "none",
            "presentationController": presentationController.map { String(describing: type(of: $0)) } ?? "none",
            "controllers": controllers,
            "views": views,
            "clearsSuperviews": asks.clearsSuperviews,
            "system": UIDevice.current.systemVersion,
        ]
        SeeThrough.tell("diagnostics", body: try? JSONSerialization.data(withJSONObject: said))
    }

    /// boppin's record, still, as the picture in the Second share sheet's header.
    private static func recordIcon() -> UIImage {
        let side: CGFloat = 180
        return UIGraphicsImageRenderer(size: CGSize(width: side, height: side)).image { context in
            let all = CGRect(x: 0, y: 0, width: side, height: side)
            UIColor.white.setFill()
            context.fill(all)
            let disc = all.insetBy(dx: 14, dy: 14)
            UIColor(white: 11 / 255, alpha: 1).setFill()
            context.cgContext.fillEllipse(in: disc)
            UIColor(white: 42 / 255, alpha: 1).setStroke()
            context.cgContext.setLineWidth(2)
            context.cgContext.strokeEllipse(in: disc.insetBy(dx: 16, dy: 16))
            context.cgContext.strokeEllipse(in: disc.insetBy(dx: 32, dy: 32))
            UIColor.white.setFill()
            context.cgContext.fillEllipse(in: disc.insetBy(dx: 50, dy: 50))
            UIColor(white: 11 / 255, alpha: 1).setFill()
            context.cgContext.fillEllipse(in: disc.insetBy(dx: 70, dy: 70))
        }
    }
}

/// The short link for the Second share sheet, with what its header shows in place of "boppin.de" alone.
private final class LinkItem: NSObject, UIActivityItemSource {
    let link: URL
    let title: String
    let icon: UIImage

    init(link: URL, title: String, icon: UIImage) {
        self.link = link
        self.title = title
        self.icon = icon
    }

    func activityViewControllerPlaceholderItem(_ activityViewController: UIActivityViewController) -> Any {
        link
    }

    func activityViewController(_ activityViewController: UIActivityViewController, itemForActivityType activityType: UIActivity.ActivityType?) -> Any? {
        link
    }

    func activityViewControllerLinkMetadata(_ activityViewController: UIActivityViewController) -> LPLinkMetadata? {
        let metadata = LPLinkMetadata()
        metadata.originalURL = link
        metadata.url = link
        metadata.title = title
        metadata.iconProvider = NSItemProvider(object: icon)
        return metadata
    }
}

/// The whole see-through screen: boppin's own dimming over the music app, and the small card at the bottom.
struct SeeThroughScreen: View {
    let entry: ShareEntry
    let stage: CardStage
    let tryAgain: () -> Void
    let leave: (String) -> Void
    @State private var dragged: CGFloat = 0

    var body: some View {
        ZStack(alignment: .bottom) {
            scrim
                .contentShape(Rectangle())
                .onTapGesture { leave("tap-beside") }
                .accessibilityHidden(true)
            if stage.cardUp {
                SmallCard(entry: entry, tall: stage.tallCard, tryAgain: tryAgain, close: { leave("close") })
                    .padding(.horizontal, 10)
                    .padding(.bottom, 10)
                    .offset(y: max(0, dragged))
                    .gesture(
                        DragGesture()
                            .onChanged { dragged = $0.translation.height }
                            .onEnded { drag in
                                if drag.translation.height > 60 {
                                    leave("drag-down")
                                } else {
                                    withAnimation(.easeOut(duration: 0.2)) { dragged = 0 }
                                }
                            }
                    )
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .ignoresSafeArea()
        .animation(.easeOut(duration: 0.25), value: stage.cardUp)
        .animation(.easeOut(duration: 0.2), value: stage.dimmed)
    }

    @ViewBuilder private var scrim: some View {
        switch stage.scrim {
        case "blur": Rectangle().fill(.ultraThinMaterial).opacity(stage.dimmed ? 1 : 0)
        case "dark": Color.black.opacity(stage.dimmed ? 0.5 : 0)
        case "none": Color.clear
        default: Color.black.opacity(stage.dimmed ? 0.25 : 0)
        }
    }
}

/// The small card of boppin's own, as drawn in row C of #236's mockups.
struct SmallCard: View {
    let entry: ShareEntry
    var tall = false
    let tryAgain: () -> Void
    let close: () -> Void

    var body: some View {
        Group {
            switch entry.state {
            case .bopping, .takingAWhile, .handingOver:
                HStack(spacing: 16) {
                    TurningRecord(playing: true)
                        .frame(width: 56, height: 56)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(Texts.pasteBoxBopping)
                            .scaledFont(size: 17, weight: .semibold, relativeTo: .body)
                            .foregroundStyle(.muted)
                        if entry.state == .takingAWhile {
                            Text(Texts.takingAWhile)
                                .scaledFont(size: 15, relativeTo: .subheadline)
                                .foregroundStyle(.muted)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    Spacer(minLength: 0)
                    Button(action: close) {
                        Image(systemName: "xmark")
                            .font(.system(size: 14, weight: .bold))
                            .foregroundStyle(.primary)
                            .frame(width: 44, height: 44)
                            .background(Color.primary.opacity(0.08), in: Circle())
                    }
                    .accessibilityLabel(Text(Texts.close))
                    .accessibilityIdentifier("prototype-close")
                }
                .padding(EdgeInsets(top: 20, leading: 22, bottom: 20, trailing: 20))
            case .refused(let refusal):
                VStack(alignment: .leading, spacing: 20) {
                    Text(ShareEntry.says(refusal))
                        .scaledFont(size: 17, relativeTo: .body)
                        .fixedSize(horizontal: false, vertical: true)
                    HStack(spacing: 10) {
                        if entry.canTryAgain {
                            Button(action: tryAgain) {
                                Text(Texts.tryAgain)
                                    .scaledFont(size: 15, weight: .medium, relativeTo: .subheadline)
                                    .frame(maxWidth: .infinity, minHeight: 48)
                                    .foregroundStyle(Color(uiColor: .systemBackground))
                                    .background(Color.primary, in: RoundedRectangle(cornerRadius: 12))
                            }
                            .accessibilityIdentifier("prototype-try-again")
                        }
                        Button(action: close) {
                            Text(Texts.close)
                                .scaledFont(size: 15, weight: .medium, relativeTo: .subheadline)
                                .frame(maxWidth: .infinity, minHeight: 48)
                                .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color.primary.opacity(0.28)))
                        }
                        .foregroundStyle(.primary)
                        .accessibilityIdentifier("prototype-close")
                    }
                }
                .padding(EdgeInsets(top: 26, leading: 22, bottom: 22, trailing: 22))
            }
        }
        .frame(maxWidth: .infinity, minHeight: tall ? 400 : nil, alignment: .leading)
        .background(Color(uiColor: .systemBackground), in: RoundedRectangle(cornerRadius: 38))
        .shadow(color: .black.opacity(0.2), radius: 20, y: 10)
    }
}
#endif
