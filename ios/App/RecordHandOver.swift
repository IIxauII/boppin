import BoppinKit
import os
import SwiftUI
import UIKit

/// The landing: the first screen's record waits, turning, while the push slides the Bop page over it, and the page's
/// own record, which takes over its turntable, slips half out of the sleeve from the frame the page comes into the
/// window. SwiftUI has no shared element for a push and no custom push can be written. A record drawn above the
/// navigation with a hole cut for the sleeve was filmed in front of the cover whenever the main thread ran late. Flown
/// inside the page, it didn't show at all: the push clips the page to its own rounded edges.
///
/// The slip counts from the page's first frame, not from the bop's answer: the main thread has stood still for most of
/// a second between the two while the page was built. It runs on Core Animation's clock, so a busy main thread doesn't
/// stall it.
@MainActor @Observable
final class RecordHandOver {
    /// The cover the record that landed shows as its label.
    private(set) var label: URL?
    /// What the Bop page's record turns on, taken from the first screen's when the page shows, so it keeps its angle.
    let turntable = Turntable()

    @ObservationIgnored private var waiting: Turntable?
    @ObservationIgnored private var began = Date.distantPast
    private static let log = Logger(subsystem: "de.boppin", category: "record")

    /// The bop landed with `label`, the first screen's record turning on `table`; with no `table` the page's record is
    /// half out from the start, as with Reduce Motion or in a Screens run.
    func land(turning table: Turntable?, label: URL?) {
        waiting = table
        self.label = label
        began = Date()
    }

    /// The Bop page's record came into the window: whether it slips out now.
    func pageShows() -> Bool {
        guard let waiting else { return false }
        self.waiting = nil
        turntable.take(from: waiting)
        Self.log.notice("slipping out \(Date().timeIntervalSince(self.began), format: .fixed(precision: 3), privacy: .public) s after the bop")
        return true
    }

    /// The wait ended otherwise, or the page covered the first screen.
    func reset() {
        waiting = nil
    }
}

/// The Bop page's record, laid out where it ends half out of the sleeve, from where it slips out after a landing.
struct LandingRecord: UIViewRepresentable {
    let handOver: RecordHandOver
    let record: TurningRecord

    func makeUIView(context: Context) -> LandingRecordView {
        LandingRecordView(handOver: handOver, record: record)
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
    private weak var handOver: RecordHandOver?
    /// When the page came into the window, until the slip is added once the record has its size.
    private var slipStarts: CFTimeInterval?

    init(handOver: RecordHandOver, record: TurningRecord) {
        self.handOver = handOver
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
        guard window != nil, handOver?.pageShows() == true else { return }
        slipStarts = CACurrentMediaTime()
        setNeedsLayout()
        layoutIfNeeded()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        host.view.frame = bounds
        guard let start = slipStarts, bounds.width > 0 else { return }
        slipStarts = nil
        // In from its place half out, so the slip is added to wherever SwiftUI puts the record.
        let side = bounds.width
        let fullyIn = PasteScreenLayout.Record(x: -PasteScreenLayout.halfOutShare * side, y: 0, diameter: side)
        let halfOut = PasteScreenLayout.Record(x: 0, y: 0, diameter: side)
        let steps = Int((RecordMotion.landingLasts * 60).rounded())
        let slip = CAKeyframeAnimation(keyPath: "position.x")
        slip.values = (0...steps).map { step in
            RecordMotion.landing(at: RecordMotion.landingLasts * Double(step) / Double(steps), from: fullyIn, to: halfOut).x
        }
        slip.isAdditive = true
        slip.duration = RecordMotion.landingLasts
        slip.beginTime = host.view.layer.convertTime(start, from: nil)
        slip.fillMode = .backwards
        slip.calculationMode = .linear
        host.view.layer.add(slip, forKey: "slip")
    }
}
