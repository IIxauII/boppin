import BoppinKit
import os
import SwiftUI
import UIKit

/// The record that lands: one record drawn above the navigation, from where the first screen's record is to half out
/// of the Bop page's sleeve, then handed to the Bop page's own record. SwiftUI has no shared element for a push and no
/// custom push can be written, so the push stays iOS's slide, and the record is drawn over it everywhere but where the
/// sleeve shows, so it reads as behind it.
///
/// The landing counts from the push's first frame, which the sleeve's probe reports, not from the bop's answer: the
/// main thread has stood still for most of a second between the two while the Bop page was built. The record moves on
/// Core Animation's clock, and the hole the sleeve makes moves with the push itself where iOS lets an animation run
/// alongside it, so a busy main thread can put neither the record nor the hole behind; else the hole follows the
/// sleeve frame by frame, which a busy main thread lets fall behind, the record in front of the cover for a frame or
/// two. The turning is SwiftUI's, on the main thread: it can stop while the page is built.
@MainActor @Observable
final class RecordFlight {
    /// The record above the navigation is the Bop page's record for now: the page hides its own.
    private(set) var flying = false
    /// The flying record is drawn: from the landing until a frame after the Bop page's own record shows. Not after, so
    /// that only the page's record turns the turntable.
    private(set) var drawn = false
    /// The cover the flying record shows as its label.
    private(set) var label: URL?
    /// What the flying record turns on, and the Bop page's own after it, so it keeps its angle at the hand-over.
    let turntable = Turntable()

    @ObservationIgnored weak var view: FlightView?
    @ObservationIgnored private var from = PasteScreenLayout.Record(x: 0, y: 0, diameter: 0)
    /// Where the sleeve comes to rest, in the window's points.
    @ObservationIgnored private var sleeve = CGRect.zero
    @ObservationIgnored private weak var probe: UIView?
    @ObservationIgnored private var began = Date.distantPast
    @ObservationIgnored private var landingStarted: CFTimeInterval?
    /// Where the sleeve was measured to rest on the frame before, and on how many frames in a row it held.
    @ObservationIgnored private var lastResting: CGRect?
    @ObservationIgnored private var measured = 0
    @ObservationIgnored private var pushEnded = false
    @ObservationIgnored private var holeMovesWithThePush = false
    @ObservationIgnored private var leftmost = CGFloat.infinity
    @ObservationIgnored private var link: CADisplayLink?
    @ObservationIgnored private var flights = 0
    @ObservationIgnored private var holeChecked = false
    private let ticker = Ticker()
    private static let log = Logger(subsystem: "de.boppin", category: "record")

    /// The bop landed: the record above the navigation takes over from the first screen's at `place`, turning as
    /// `table` does, until the Bop page's sleeve shows and it lands in it, at `sleeve` as BoppinKit places it.
    func land(from place: PasteScreenLayout.Record, into sleeve: PasteScreenLayout.Square, turning table: Turntable, label: URL?) {
        end()
        flights += 1
        turntable.take(from: table)
        self.label = label
        from = place
        self.sleeve = CGRect(x: sleeve.x, y: sleeve.y, width: sleeve.side, height: sleeve.side)
        began = Date()
        landingStarted = nil
        lastResting = nil
        measured = 0
        pushEnded = false
        holeMovesWithThePush = false
        holeChecked = false
        leftmost = .infinity
        flying = true
        drawn = true
        view?.show(at: place)
        ticker.onTick = { [weak self] in self?.tick() }
        let everyFrame = CADisplayLink(target: ticker, selector: #selector(Ticker.tick))
        everyFrame.add(to: .main, forMode: .common)
        link = everyFrame
    }

    /// The Bop page's sleeve came into the window: the push's first frame.
    func sleeveShowed(_ probe: UIView) {
        self.probe = probe
        if flying, landingStarted == nil { startLanding() }
    }

    private func startLanding() {
        guard let probe, let view, landingStarted == nil else { return }
        // Where BoppinKit places the sleeve, not where it measures in this frame: its page isn't laid out under the
        // navigation bar yet, and the filming had the record aim some 100 points above it. Nor a frame later: the
        // main thread builds the page all through the push, and the filming had the record wait, whole, over the
        // cover. The page comes in from the right edge.
        let resting = sleeve
        let start = CACurrentMediaTime()
        landingStarted = start
        lastResting = nil
        measured = 0
        view.land(from: from, into: PasteScreenLayout.Square(x: resting.minX, y: resting.minY, side: resting.width), at: start)
        view.cutHole(at: resting.offsetBy(dx: probe.window?.bounds.width ?? 0, dy: 0))
        if let coordinator = probe.owningController?.transitionCoordinator {
            let flight = flights
            holeMovesWithThePush = coordinator.animate(alongsideTransition: { _ in
                view.cutHole(at: resting)
            }, completion: { [weak self] context in
                guard let self, flight == self.flights else { return }
                self.pushEnded = true
                if context.isCancelled { self.end() }
            })
        }
        Self.log.notice("landing from \(self.from.x, privacy: .public), \(self.from.y, privacy: .public) into \(resting.minX, privacy: .public), \(resting.minY, privacy: .public), \(resting.width, privacy: .public) wide, \(Date().timeIntervalSince(self.began), format: .fixed(precision: 3), privacy: .public) s after the bop; the hole moves \(self.holeMovesWithThePush ? "with the push" : "frame by frame", privacy: .public)")
    }

    private func tick() {
        guard flying else { return }
        guard let probe, probe.window != nil else {
            // The page went, as after an arrival, or never came.
            if landingStarted != nil || Date().timeIntervalSince(began) > 6 { end() }
            return
        }
        guard let started = landingStarted else {
            startLanding()
            return
        }
        let shown = Self.shownFrame(of: probe)
        // An alongside animation added once the push already runs may be applied at once, unanimated: the hole would
        // wait at the sleeve's rest while the sleeve still slides. The frames then say where the sleeve is.
        if holeMovesWithThePush, !holeChecked, CACurrentMediaTime() - started > 0.05 {
            holeChecked = true
            if !pushEnded, view?.holeIsAnimating == false {
                holeMovesWithThePush = false
                Self.log.notice("the hole wasn't animated with the push: it follows the sleeve frame by frame")
            }
        }
        if !holeMovesWithThePush { view?.cutHole(at: shown) }
        leftmost = min(leftmost, shown.minX)
        let resting = Self.restingFrame(of: probe)
        measured = lastResting.map { Self.near($0, resting) } == true ? measured + 1 : 1
        lastResting = resting
        // Three frames agree, and not with BoppinKit: a page laid out otherwise, as in an iPad's narrower column. The
        // record turns there from where it is, and the hole follows the sleeve frame by frame.
        if measured == 3, resting.width > 0, !Self.near(resting, sleeve) {
            sleeve = resting
            view?.land(from: from, into: PasteScreenLayout.Square(x: resting.minX, y: resting.minY, side: resting.width), at: started)
            holeMovesWithThePush = false
            Self.log.notice("re-aimed at \(resting.minX, privacy: .public), \(resting.minY, privacy: .public), \(resting.width, privacy: .public) wide")
        }
        let elapsed = CACurrentMediaTime() - started
        let atRest = abs(shown.minX - resting.minX) < 0.5 && abs(shown.minY - resting.minY) < 0.5
        if shown.minX > leftmost + 8 {
            // The page started back: its own record goes with it.
            end()
        } else if elapsed >= RecordMotion.landingLasts, pushEnded || atRest {
            end()
        } else if elapsed > RecordMotion.landingLasts + 4 {
            end()
        }
    }

    /// The Bop page's own record takes over where this one is, in the frame after it shows.
    func end() {
        link?.invalidate()
        link = nil
        guard flying else { return }
        flying = false
        let flight = flights
        Task { @MainActor [weak self] in
            try? await Task.sleep(for: .milliseconds(50))
            guard let self, flight == self.flights, !self.flying else { return }
            self.drawn = false
            self.view?.hide()
        }
    }

    private static func near(_ one: CGRect, _ other: CGRect) -> Bool {
        abs(one.minX - other.minX) < 1 && abs(one.minY - other.minY) < 1 && abs(one.width - other.width) < 1
    }

    /// The sleeve where the push shows it now, in the window's points.
    private static func shownFrame(of probe: UIView) -> CGRect {
        guard let layer = probe.layer.presentation(), let root = probe.window?.layer.presentation() else {
            return probe.convert(probe.bounds, to: nil)
        }
        return layer.convert(layer.bounds, to: root)
    }

    /// The sleeve where it rests once the push has ended: in its page, put where the navigation puts a page.
    private static func restingFrame(of probe: UIView) -> CGRect {
        guard let navigation = probe.owningController?.navigationController,
              let page = navigation.topViewController?.view, probe.isDescendant(of: page) else {
            return probe.convert(probe.bounds, to: nil)
        }
        return navigation.view.convert(probe.convert(probe.bounds, to: page), to: nil)
    }
}

/// Draws the record that lands, above everything, and hides it where the sleeve is.
final class FlightView: UIView {
    private let clip = UIView()
    /// The mask is these four, around the hole: the record shows where they are.
    private let holeMask = UIView()
    private let bars = (0..<4).map { _ in UIView() }
    private let host: UIHostingController<FlyingRecord>

    init(flight: RecordFlight, covers: Covers) {
        host = UIHostingController(rootView: FlyingRecord(flight: flight, covers: covers))
        super.init(frame: .zero)
        isUserInteractionEnabled = false
        accessibilityElementsHidden = true
        isHidden = true
        host.view.backgroundColor = .clear
        host.safeAreaRegions = []
        clip.isUserInteractionEnabled = false
        addSubview(clip)
        clip.addSubview(host.view)
        for bar in bars {
            bar.backgroundColor = .black
            holeMask.addSubview(bar)
        }
        clip.mask = holeMask
    }

    required init?(coder: NSCoder) {
        fatalError("not from a storyboard")
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        clip.frame = bounds
        holeMask.frame = clip.bounds
    }

    var holeIsAnimating: Bool {
        bars.contains { !($0.layer.animationKeys() ?? []).isEmpty }
    }

    /// Where the record is when the bop lands, whole, before the sleeve shows.
    func show(at place: PasteScreenLayout.Record) {
        host.view.layer.removeAllAnimations()
        host.view.transform = .identity
        host.view.bounds = CGRect(x: 0, y: 0, width: place.diameter, height: place.diameter)
        host.view.center = convert(Self.center(of: place), from: nil)
        cutHole(at: .zero)
        isHidden = false
    }

    /// The landing, from `from` to half out of `sleeve`, on Core Animation's clock from `start`.
    func land(from: PasteScreenLayout.Record, into sleeve: PasteScreenLayout.Square, at start: CFTimeInterval) {
        let end = PasteScreenLayout.halfOut(of: sleeve)
        let steps = Int((RecordMotion.landingLasts * 60).rounded())
        let places = (0...steps).map { step in
            RecordMotion.landing(at: RecordMotion.landingLasts * Double(step) / Double(steps), from: from, into: sleeve)
        }
        let layer = host.view.layer
        layer.removeAllAnimations()
        host.view.bounds = CGRect(x: 0, y: 0, width: end.diameter, height: end.diameter)
        host.view.center = convert(Self.center(of: end), from: nil)

        let position = CAKeyframeAnimation(keyPath: "position")
        position.values = places.map { NSValue(cgPoint: convert(Self.center(of: $0), from: nil)) }
        let scale = CAKeyframeAnimation(keyPath: "transform.scale")
        scale.values = places.map { $0.diameter / end.diameter }
        for animation in [position, scale] {
            animation.duration = RecordMotion.landingLasts
            animation.beginTime = layer.convertTime(start, from: nil)
            animation.fillMode = .backwards
            animation.calculationMode = .linear
            layer.add(animation, forKey: animation.keyPath)
        }
    }

    /// Hides the record inside `hole`, in the window's points; `.zero` hides it nowhere.
    func cutHole(at hole: CGRect) {
        let size = bounds.size
        guard hole.width > 0 else {
            bars[0].frame = CGRect(origin: .zero, size: size)
            for bar in bars.dropFirst() { bar.frame = .zero }
            return
        }
        let inside = convert(hole, from: nil)
        bars[0].frame = CGRect(x: 0, y: 0, width: size.width, height: max(0, inside.minY))
        bars[1].frame = CGRect(x: 0, y: inside.maxY, width: size.width, height: max(0, size.height - inside.maxY))
        bars[2].frame = CGRect(x: 0, y: inside.minY, width: max(0, inside.minX), height: inside.height)
        bars[3].frame = CGRect(x: inside.maxX, y: inside.minY, width: max(0, size.width - inside.maxX), height: inside.height)
    }

    func hide() {
        isHidden = true
        host.view.layer.removeAllAnimations()
        for bar in bars { bar.layer.removeAllAnimations() }
    }

    private static func center(of place: PasteScreenLayout.Record) -> CGPoint {
        CGPoint(x: place.x + place.diameter / 2, y: place.y + place.diameter / 2)
    }
}

struct FlyingRecord: View {
    let flight: RecordFlight
    let covers: Covers

    var body: some View {
        if flight.drawn {
            TurningRecord(playing: false, label: covers.image(flight.label), turntable: flight.turntable)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }
}

/// Over the whole window, above the navigation.
struct FlightOverlay: UIViewRepresentable {
    let flight: RecordFlight
    let covers: Covers

    func makeUIView(context: Context) -> FlightView {
        let view = FlightView(flight: flight, covers: covers)
        flight.view = view
        return view
    }

    func updateUIView(_ view: FlightView, context: Context) {
        flight.view = view
    }
}

/// Laid out as the Bop page's sleeve, so the flight can ask UIKit where the push shows it.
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

final class ProbeView: UIView {
    weak var flight: RecordFlight?

    override func didMoveToWindow() {
        super.didMoveToWindow()
        if window != nil { flight?.sleeveShowed(self) }
    }
}

@MainActor private final class Ticker: NSObject {
    var onTick: (() -> Void)?

    @objc func tick() {
        onTick?()
    }
}

private extension UIView {
    var owningController: UIViewController? {
        var next: UIResponder? = self
        while let responder = next {
            if let controller = responder as? UIViewController { return controller }
            next = responder.next
        }
        return nil
    }
}
