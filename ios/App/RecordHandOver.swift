import BoppinKit
import SwiftUI
import UIKit

/// The landing: the first screen's record waits, turning, while the push slides the Bop page over it, and the page's
/// own record, which takes over its turntable, slips half out of the sleeve from the frame the page comes into the
/// window. Not a record flown into the sleeve: SwiftUI has no shared element for a push and no custom push can be
/// written; drawn above the navigation with a hole cut for the sleeve, it shows in front of the cover whenever the main
/// thread runs late, and drawn in the page, the push clips it to the page's rounded edges.
///
/// The slip counts from the page's first frame, not from the bop's answer: the main thread can stand still for most of
/// a second between the two while the page is built. It runs on Core Animation's clock, so a busy main thread doesn't
/// stall it.
@MainActor @Observable
final class RecordHandOver {
    /// What the Bop page's record turns on, taken from the first screen's when the page shows, so it keeps its angle.
    let turntable = Turntable()

    @ObservationIgnored private var waiting: Turntable?

    /// The bop landed, the first screen's record turning on `table`; with no `table` the page's record is half out from
    /// the start, as with Reduce Motion or in a Screens run.
    func land(turning table: Turntable?) {
        waiting = table
    }

    /// The Bop page's record came into the window: whether it slips out now, having taken over the turntable.
    func pageCameIn() -> Bool {
        guard let waiting else { return false }
        self.waiting = nil
        turntable.take(from: waiting)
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
        guard window != nil, handOver?.pageCameIn() == true else { return }
        slipStarts = CACurrentMediaTime()
        setNeedsLayout()
        layoutIfNeeded()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        host.view.frame = bounds
        guard let start = slipStarts, bounds.width > 0 else { return }
        slipStarts = nil
        // Added to wherever SwiftUI puts the record, half out.
        let steps = Int((RecordMotion.landingLasts * 60).rounded())
        let slip = CAKeyframeAnimation(keyPath: "position.x")
        slip.values = (0...steps).map { step in
            RecordMotion.slip(at: RecordMotion.landingLasts * Double(step) / Double(steps), diameter: bounds.width)
        }
        slip.isAdditive = true
        slip.duration = RecordMotion.landingLasts
        slip.beginTime = host.view.layer.convertTime(start, from: nil)
        slip.fillMode = .backwards
        slip.calculationMode = .linear
        host.view.layer.add(slip, forKey: "slip")
    }
}
