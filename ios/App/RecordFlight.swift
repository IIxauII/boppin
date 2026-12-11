import BoppinKit
import os
import SwiftUI
import UIKit

/// The record that lands is the Bop page's own, drawn in the page under its cover: it takes over where the first
/// screen's record waits and slips half out of the sleeve while the push slides the page in. SwiftUI has no shared
/// element for a push and no custom push can be written. A record drawn above the navigation, with a hole cut where the
/// sleeve shows, was filmed in front of the cover for two frames and more whenever the main thread ran late: in the
/// page, the cover is in front of it whatever the main thread does.
///
/// The landing counts from the frame the page comes into the window, not from the bop's answer: the main thread has
/// stood still for most of a second between the two while the page was built. The first screen's record waits where it
/// is until then.
@MainActor @Observable
final class RecordFlight {
    /// The Bop page's record has taken over: the first screen's own is out of sight.
    private(set) var handedOver = false
    /// The cover the record that lands shows as its label.
    private(set) var label: URL?
    /// What the Bop page's record turns on, taken from the first screen's at the hand-over, so it keeps its angle.
    let turntable = Turntable()

    @ObservationIgnored private var waiting: (glide: RecordGlide, turntable: Turntable)?
    @ObservationIgnored private var began = Date.distantPast
    private static let log = Logger(subsystem: "de.boppin", category: "record")

    /// The bop landed with `label`: the Bop page's record takes over from the first screen's, which `glide` places and
    /// `table` turns, once the page shows; with no `glide` it is half out from the start.
    func land(from glide: RecordGlide?, turning table: Turntable, label: URL?) {
        waiting = glide.map { (glide: $0, turntable: table) }
        self.label = label
        handedOver = false
        began = Date()
    }

    /// The Bop page's record came into the window: where the first screen's is now, in the window's points, or `nil`
    /// when it doesn't land from there.
    func pageTakesOver() -> PasteScreenLayout.Record? {
        guard let waiting else { return nil }
        self.waiting = nil
        turntable.take(from: waiting.turntable)
        handedOver = true
        let place = waiting.glide.place(at: .now)
        Self.log.notice("landing from \(place.x, privacy: .public), \(place.y, privacy: .public), \(Date().timeIntervalSince(self.began), format: .fixed(precision: 3), privacy: .public) s after the bop")
        return place
    }

    /// The first screen is covered, or its wait ended otherwise: its own record is in sight again.
    func reset() {
        waiting = nil
        handedOver = false
    }

    static func landed(ticks: Int, longestGap: CFTimeInterval) {
        log.notice("landed in \(ticks, privacy: .public) frames, the longest \(longestGap * 1000, format: .fixed(precision: 0), privacy: .public) ms")
    }
}

/// The Bop page's record, laid out where it ends half out of the sleeve. After a landing it starts where the first
/// screen's record was, wherever the push has the page then.
struct LandingRecord: UIViewRepresentable {
    let flight: RecordFlight
    let record: TurningRecord

    func makeUIView(context: Context) -> LandingRecordView {
        LandingRecordView(flight: flight, record: record)
    }

    func updateUIView(_ view: LandingRecordView, context: Context) {
        view.host.rootView = HostedRecord(record: record)
    }
}

struct HostedRecord: View {
    let record: TurningRecord

    var body: some View {
        record.frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

final class LandingRecordView: UIView {
    let host: UIHostingController<HostedRecord>
    private weak var flight: RecordFlight?
    /// Where the first screen's record was, in the window's points.
    private var from: PasteScreenLayout.Record?
    private var started: CFTimeInterval = 0
    private var link: CADisplayLink?
    private let ticker = Ticker()
    private var ticks = 0
    private var lastTick: CFTimeInterval = 0
    private var longestGap: CFTimeInterval = 0

    init(flight: RecordFlight, record: TurningRecord) {
        self.flight = flight
        host = UIHostingController(rootView: HostedRecord(record: record))
        super.init(frame: .zero)
        isUserInteractionEnabled = false
        host.view.backgroundColor = .clear
        host.safeAreaRegions = []
        addSubview(host.view)
    }

    required init?(coder: NSCoder) {
        fatalError("not from a storyboard")
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        guard window != nil else {
            link?.invalidate()
            link = nil
            return
        }
        guard from == nil, let place = flight?.pageTakesOver() else { return }
        from = place
        started = CACurrentMediaTime()
        lastTick = started
        follow(at: started)
        ticker.onTick = { [weak self] in self?.tick() }
        let everyFrame = CADisplayLink(target: ticker, selector: #selector(Ticker.tick))
        everyFrame.add(to: .main, forMode: .common)
        link = everyFrame
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        if link == nil { host.view.frame = bounds } else { follow(at: CACurrentMediaTime()) }
    }

    private func tick() {
        let now = CACurrentMediaTime()
        ticks += 1
        longestGap = max(longestGap, now - lastTick)
        lastTick = now
        guard now - started < RecordMotion.landingLasts, window != nil else {
            link?.invalidate()
            link = nil
            host.view.frame = bounds
            RecordFlight.landed(ticks: ticks, longestGap: longestGap)
            return
        }
        follow(at: now)
    }

    /// Puts the record `now` into the landing: from where the page shows the first screen's spot this frame, so the
    /// record stays put while the page slides under it, to its own place in the page. A frame the main thread misses,
    /// it rides with the page.
    private func follow(at now: CFTimeInterval) {
        guard let from else { return }
        let start = Self.record(inShown: shown(CGRect(x: from.x, y: from.y, width: from.diameter, height: from.diameter)))
        let here = bounds.width > 0
            ? RecordMotion.landing(at: now - started, from: start, to: PasteScreenLayout.Record(x: 0, y: 0, diameter: bounds.width))
            : start
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        host.view.frame = CGRect(x: here.x, y: here.y, width: here.diameter, height: here.diameter)
        CATransaction.commit()
    }

    /// `rect`, in the window's points, in this view's where the push shows it now, not where it ends.
    private func shown(_ rect: CGRect) -> CGRect {
        guard let window, let mine = layer.presentation(), let root = window.layer.presentation() else {
            return convert(rect, from: nil)
        }
        return mine.convert(rect, from: root)
    }

    private static func record(inShown rect: CGRect) -> PasteScreenLayout.Record {
        PasteScreenLayout.Record(x: rect.minX, y: rect.minY, diameter: rect.width)
    }
}

@MainActor private final class Ticker: NSObject {
    var onTick: (() -> Void)?

    @objc func tick() {
        onTick?()
    }
}
