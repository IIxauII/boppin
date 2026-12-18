import BoppinKit
import SwiftUI
import UIKit

/// No record flies into the sleeve, as SwiftUI has no shared element for a push: one drawn above the navigation shows
/// in front of the cover whenever the main thread runs late, and one drawn in the page is clipped to its rounded edges.
@MainActor @Observable
final class RecordHandOver {
    let turntable = Turntable()

    @ObservationIgnored private var waiting: Turntable?

    func land(turning table: Turntable?) {
        waiting = table
    }

    func pageCameIn() -> Bool {
        guard let waiting else { return false }
        self.waiting = nil
        turntable.take(from: waiting)
        return true
    }

    func reset() {
        waiting = nil
    }
}

/// In UIKit, so the slip runs on Core Animation's clock and a busy main thread doesn't stall it.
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
    /// Counted from the page's first frame, not the bop's answer: building the page can hold the main thread for most
    /// of a second.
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
