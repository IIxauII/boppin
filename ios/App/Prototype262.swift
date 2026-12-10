import BoppinKit
import os
import SwiftUI
import UIKit

// PROTOTYPE for #262, "Does the picked motion hold up in the iOS boppin app?". Throwaway: never merged.
// Everything the picked motion needs that the app has no place for yet is in this file: what a UI test switches,
// where things rest, the record's moves as functions of time, and the one record drawn above the NavigationStack.

/// What a UI test's launch environment switches.
enum Prototype {
    private static let environment = ProcessInfo.processInfo.environment

    /// Starts past the first-open slides with no Saved music app, as a Screens run does.
    static let on = environment["PROTOTYPE"] == "YES"
    /// 4 plays the wait, the push and the landing at a quarter of their speed.
    static let slow = max(1, Double(environment["PROTOTYPE_SLOW"] ?? "") ?? 1)
    /// iOS 27's cross-fade in place of the push's slide.
    static let crossFadePush = environment["PROTOTYPE_PUSH"] == "crossFade"
    /// `id:Name`, saved at launch.
    static let savedMusicApp: MusicApp? = {
        guard let parts = environment["PROTOTYPE_SAVED_MUSIC_APP"]?.split(separator: ":"), parts.count == 2 else { return nil }
        return MusicApp(id: String(parts[0]), name: String(parts[1]))
    }()
    /// A Claimed link the running app opens by itself `claimsAfter` seconds after launch: a UI test's own way of
    /// handing one over relaunches the app.
    static let claims = environment["PROTOTYPE_CLAIM"].flatMap(URL.init(string:))
    static let claimsAfter = Double(environment["PROTOTYPE_CLAIM_AFTER"] ?? "") ?? 8
    /// It opens when the stand-in answers `GET /prototype?wait=claim`, which a UI test's `go=1` lets it do: the
    /// test then starts the scene without asking the app anything.
    static let claimsOnGo = environment["PROTOTYPE_CLAIM_AFTER"] == "go"
    /// Its screen is there with no push to watch and its record in place, for a cold start filmed both ways.
    static let claimsPlainly = environment["PROTOTYPE_CLAIM_PUSH"] == "plain"
    static let launched = Date()

    static let curve = UnitCurve.bezier(startControlPoint: UnitPoint(x: 0.2, y: 0.8), endControlPoint: UnitPoint(x: 0.2, y: 1))
    private static let log = Logger(subsystem: "boppin.prototype", category: "motion")

    static func note(_ text: String) {
        log.notice("\(text, privacy: .public)")
    }

    @MainActor private static let stalls = Stalls()

    /// Notes every time the main thread stood still, from now on: a UI test's question to the app holds it for
    /// seconds on a runner, and what the video shows then is the test, not the motion.
    @MainActor static func watchTheMainThread() {
        guard on else { return }
        stalls.start()
    }

    @MainActor static var window: UIWindow? {
        UIApplication.shared.connectedScenes.lazy.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first
    }

    /// The system's own animations in the app's window, the push among them, at the same quarter speed.
    @MainActor static func slowTheWindow() {
        guard slow != 1 else { return }
        window?.layer.speed = Float(1 / slow)
    }
}

/// Where a record is: its top left corner and its diameter, in the window's points.
struct Place: Equatable, Sendable {
    var x = 0.0
    var y = 0.0
    var d = 0.0

    func mixed(with other: Place, _ p: Double) -> Place {
        Place(x: x + (other.x - x) * p, y: y + (other.y - y) * p, d: d + (other.d - d) * p)
    }

    var said: String {
        String(format: "(%.1f, %.1f, %.1f)", x, y, d)
    }
}

/// Where things rest on the first screen and where the Bop page's sleeve will be, in the window's points.
struct ScreenLayout {
    let size: CGSize
    let top: Double
    let bottom: Double
    /// Where the reader's own points start: the record's offsets are counted from there.
    let origin: Double

    /// `frame` is the global frame of a reader that keeps to the safe area and ignores the keyboard.
    @MainActor init(reader frame: CGRect) {
        let window = Prototype.window
        size = window?.bounds.size ?? CGSize(width: frame.width, height: frame.maxY + 34)
        top = window.map { Double($0.safeAreaInsets.top) } ?? frame.minY
        bottom = window.map { Double($0.safeAreaInsets.bottom) } ?? 34
        origin = frame.minY
    }

    /// The Paste box at rest: 12 pt above the home indicator's space, 64 pt tall.
    var boxTop: Double { size.height - bottom - 12 - 64 }

    /// The record at rest: the box across its lower edge, a third of it past the right edge.
    var rest: Place {
        let d = min(480, boxTop + 24 - 300)
        return Place(x: size.width - d * 0.7, y: boxTop + 24 - d, d: d)
    }

    /// The Bop page's sleeve before there is a Bop page to ask: `min(76%, 300)` of its column, a tenth to the left,
    /// 82 pt under the safe area's top (the navigation bar's 54 and the page's 28, measured on the Screens
    /// reference of the Bop page on an iPhone 17 with iOS 27.2).
    var sleeve: CGRect {
        let side = min((min(size.width, 468) - 40) * 0.76, 300)
        return CGRect(x: (size.width - side) / 2 - side * 0.1, y: top + 82, width: side, height: side)
    }

    static func fullyIn(_ sleeve: CGRect) -> Place {
        Place(x: sleeve.minX + sleeve.width * 0.03, y: sleeve.minY + sleeve.width * 0.03, d: sleeve.width * 0.94)
    }

    static func halfOut(_ sleeve: CGRect) -> Place {
        var place = fullyIn(sleeve)
        place.x += place.d * 0.26
        return place
    }
}

/// The landing as picked in #251: how far out of the sleeve the record is `t` seconds after the bop landed, as a
/// share of its width. Out to 26% in 0.7 s on boppin.de's curve, and from 0.385 s a dip of 6% back in over 0.65 s.
enum Landing {
    static let lasts = 0.385 + 0.65

    static func out(at t: Double) -> Double {
        0.26 * Prototype.curve.value(at: t / 0.7) - 0.06 * sin(Double.pi * min(1, max(0, (t - 0.385) / 0.65)))
    }
}

/// One move of the first screen's record, as a function of time, so the place it is at is known at any moment: a
/// refusal turns it round from there, and the record above the navigation takes over from there.
struct Glide {
    enum Kind {
        case move
        /// Reduce Motion: out where it is, in where it goes.
        case fade
    }

    var kind = Kind.move
    var from: Place
    var to: Place
    var start: Date
    var duration: Double
    /// Hidden until then, and 0.3 s fading in after.
    var appears: Date?

    static func still(_ place: Place, appearing: Date? = nil) -> Glide {
        Glide(from: place, to: place, start: .distantPast, duration: 0, appears: appearing)
    }

    func place(at now: Date) -> Place {
        let t = now.timeIntervalSince(start)
        switch kind {
        case .move: return t < 0 ? from : duration <= 0 ? to : from.mixed(with: to, Prototype.curve.value(at: t / duration))
        case .fade: return t < 0.15 ? from : to
        }
    }

    func opacity(at now: Date) -> Double {
        if let appears {
            return min(1, max(0, now.timeIntervalSince(appears) / (0.3 * Prototype.slow)))
        }
        guard kind == .fade else { return 1 }
        let t = now.timeIntervalSince(start)
        return t < 0.15 ? 1 - t / 0.15 : min(1, (t - 0.15) / 0.15)
    }
}

/// The record drawn above the NavigationStack while a push runs under it, as #249 found: it takes over from the first
/// screen's record where that is, and hands over to the pushed screen's own record once the push has ended and the
/// move is done, or at once when the page starts back.
///
/// It moves from the first frame that has the pushed screen in the window, not from the moment the bop landed: on a
/// runner the main thread stands still for 0.6 to 1.2 s between the two while the screen is built, and a move
/// counted from the landing was over before the push showed.
@MainActor @Observable
final class RecordFlight {
    enum Kind {
        /// A paste's bop landed: from the sleeve's place to half out, the Bop page pushed under it.
        case landing
        /// A Claimed link: from the first screen's rest to the sleeve's place, its screen pushed under it.
        case claimed
    }

    private(set) var kind: Kind?
    private(set) var cover: URL?
    /// The sleeve as it shows right now, wherever the push has it: the record is not drawn there.
    private(set) var hole: CGRect?
    /// How much of the sleeve shows, for a push that fades.
    private(set) var holeOpacity = 1.0

    let turntable = Turntable()
    /// A view the pushed screen lays out as its sleeve.
    @ObservationIgnored weak var probe: UIView?
    @ObservationIgnored private var from = Place()
    @ObservationIgnored private var sleeve = CGRect.zero
    @ObservationIgnored private var began = Date.distantPast
    /// When the pushed screen first showed; nil until then, and the record stays where it was taken over.
    @ObservationIgnored private var start: Date?
    @ObservationIgnored private var link: CADisplayLink?
    private let ticker = Ticker()
    @ObservationIgnored private var leftmost = Double.infinity
    @ObservationIgnored private var corrected = false
    @ObservationIgnored private var ticks = 0

    /// Fast while it rises for a Claimed link; a landing slows to the Bop page's turning.
    var playing: Bool { kind == .claimed }

    func land(from place: Place, taking table: Turntable, sleeve: CGRect, cover: URL?) {
        begin(.landing, from: place, taking: table, sleeve: sleeve, cover: cover)
    }

    func rise(from place: Place, taking table: Turntable, sleeve: CGRect) {
        begin(.claimed, from: place, taking: table, sleeve: sleeve, cover: nil)
    }

    func place(at now: Date) -> Place {
        guard let start else { return from }
        let t = now.timeIntervalSince(start) / Prototype.slow
        if kind == .claimed {
            return from.mixed(with: ScreenLayout.fullyIn(sleeve), Prototype.curve.value(at: t / 0.65))
        }
        // #251's prototype: from where the record is to half out, with the dip.
        let end = ScreenLayout.halfOut(sleeve)
        var place = from.mixed(with: end, Prototype.curve.value(at: t / 0.7))
        place.x -= 0.06 * end.d * sin(Double.pi * min(1, max(0, (t - 0.385) / 0.65)))
        return place
    }

    private var lasts: Double { kind == .claimed ? 0.65 : Landing.lasts }

    private func begin(_ kind: Kind, from place: Place, taking table: Turntable, sleeve: CGRect, cover: URL?) {
        link?.invalidate()
        turntable.take(from: table)
        from = place
        self.sleeve = sleeve
        self.cover = cover
        began = Date()
        start = nil
        leftmost = .infinity
        corrected = false
        ticks = 0
        hole = nil
        holeOpacity = 1
        self.kind = kind
        ticker.onTick = { [weak self] in self?.tick() }
        let everyFrame = CADisplayLink(target: ticker, selector: #selector(Ticker.tick))
        everyFrame.add(to: .main, forMode: .common)
        link = everyFrame
        Prototype.note("flight \(kind) begins at \(place.said), sleeve expected at \(sleeve.debugDescription)")
    }

    private func tick() {
        guard let kind else { return }
        ticks += 1
        let now = Date()
        guard let probe, let window = probe.window else {
            let waited = now.timeIntervalSince(began)
            if waited > 6 { end("no screen took the record, \(waited) s after it began") }
            return
        }
        if start == nil {
            start = now
            Prototype.note(String(format: "the pushed screen shows %.3f s after the flight began", now.timeIntervalSince(began)))
        }
        let age = now.timeIntervalSince(start ?? now) / Prototype.slow
        // Where the page will rest, and where the push shows it now.
        let model = probe.convert(probe.bounds, to: nil)
        var shown = model
        var opacity = 1.0
        if let layer = probe.layer.presentation(), let root = window.layer.presentation() {
            shown = layer.convert(layer.bounds, to: root)
            var up: CALayer? = layer
            while let each = up, each !== root {
                opacity *= Double(each.opacity)
                up = each.superlayer
            }
        }
        if kind == .landing {
            if hole != shown { hole = shown }
            if holeOpacity != opacity { holeOpacity = opacity }
        }
        if !corrected, abs(model.minX - sleeve.minX) < 40, abs(model.minY - sleeve.minY) < 40, abs(model.width - sleeve.width) < 40 {
            corrected = true
            Prototype.note("the sleeve expected at \(sleeve.debugDescription) rests at \(model.debugDescription), \(age) s in")
            sleeve = model
        }
        if ticks % 6 == 1 {
            Prototype.note(String(format: "%.3f s: the sleeve shows at (%.1f, %.1f), rests at (%.1f, %.1f), opacity %.2f", age, shown.minX, shown.minY, model.minX, model.minY, opacity))
        }
        leftmost = min(leftmost, shown.minX)
        if kind == .landing, shown.minX > leftmost + 8 {
            end(String(format: "the page started back %.3f s in", age))
        } else if age >= lasts, corrected, abs(shown.minX - model.minX) < 0.5, abs(shown.minY - model.minY) < 0.5, opacity > 0.99 {
            end(String(format: "handed over %.3f s in", age))
        } else if age > lasts + 4 {
            end(String(format: "the page never came to rest, %.3f s in", age))
        }
    }

    private func end(_ why: String) {
        Prototype.note("flight ends: \(why)")
        link?.invalidate()
        link = nil
        kind = nil
        hole = nil
    }
}

@MainActor private final class Stalls: NSObject {
    private var link: CADisplayLink?
    private var last = 0.0

    func start() {
        guard link == nil else { return }
        let everyFrame = CADisplayLink(target: self, selector: #selector(tick(_:)))
        everyFrame.add(to: .main, forMode: .common)
        link = everyFrame
    }

    @objc private func tick(_ link: CADisplayLink) {
        let now = CACurrentMediaTime()
        if last > 0, now - last > 0.1 {
            Prototype.note(String(format: "the main thread stood still for %.2f s", now - last))
        }
        last = now
    }
}

@MainActor private final class Ticker: NSObject {
    var onTick: (() -> Void)?

    @objc func tick() {
        onTick?()
    }
}

/// The record above the NavigationStack, drawn everywhere but where the sleeve shows, so it reads as behind it.
struct FlightOverlay: View {
    @Environment(RecordFlight.self) private var flight
    @Environment(CoverArt.self) private var covers

    var body: some View {
        if flight.kind != nil {
            TimelineView(.animation) { timeline in
                let place = flight.place(at: timeline.date)
                GeometryReader { _ in
                    TurningRecord(playing: flight.playing, label: covers.image(flight.cover), turntable: flight.turntable)
                        .frame(width: place.d, height: place.d)
                        .offset(x: place.x, y: place.y)
                }
                .mask {
                    ZStack(alignment: .topLeading) {
                        Color.black
                        if let hole = flight.hole {
                            RoundedRectangle(cornerRadius: 4)
                                .frame(width: hole.width, height: hole.height)
                                .offset(x: hole.minX, y: hole.minY)
                                .opacity(flight.holeOpacity)
                                .blendMode(.destinationOut)
                        }
                    }
                    .compositingGroup()
                }
                .ignoresSafeArea()
            }
            .ignoresSafeArea()
            .allowsHitTesting(false)
        }
    }
}

/// Laid out as the pushed screen's sleeve, so the flight can ask UIKit where the push shows it.
struct SleeveProbe: UIViewRepresentable {
    let flight: RecordFlight

    func makeUIView(context: Context) -> ProbeView {
        let view = ProbeView()
        view.isUserInteractionEnabled = false
        view.flight = flight
        return view
    }

    func updateUIView(_ view: ProbeView, context: Context) {}
}

/// The flight asks the one that came into the window last: a Claimed link's screen swaps its waiting sleeve for the
/// Bop page's while the record still rises, and an update of the one going away took the flight's eyes off the new
/// one.
final class ProbeView: UIView {
    weak var flight: RecordFlight?

    override func didMoveToWindow() {
        super.didMoveToWindow()
        if window != nil { flight?.probe = self }
    }
}

/// Covers by address, so the record that takes over from another has the same label from its first frame.
@MainActor @Observable
final class CoverArt {
    private var images: [URL: Image] = [:]
    @ObservationIgnored private var asked: Set<URL> = []

    func image(_ url: URL?) -> Image? {
        url.flatMap { images[$0] }
    }

    func load(_ url: URL?) {
        guard let url, !asked.contains(url) else { return }
        asked.insert(url)
        Task {
            guard let data = try? await URLSession.shared.data(from: url).0, let picture = UIImage(data: data) else { return }
            images[url] = Image(uiImage: picture)
        }
    }
}

/// A destination pushed with iOS 27's cross-fade in place of the slide. The transition sits on the destination
/// itself, outside any `if`: inside one, the first try, the push still slid.
struct CrossFadePush<Page: View>: ViewModifier {
    let shown: Binding<Bool>
    @ViewBuilder let page: () -> Page

    func body(content: Content) -> some View {
        if #available(iOS 27, *) {
            content.navigationDestination(isPresented: shown) {
                page().navigationTransition(.crossFade)
            }
        } else {
            content
        }
    }
}
