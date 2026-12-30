#if DEBUG
import Testing

@testable import BoppinKit

@MainActor private final class GrainHarness {
    private(set) var waits = 0
    private(set) var cancellations = 0
    private(set) var posted: [String] = []
    private var pending: [@MainActor () -> Void] = []
    lazy var grain = GrainForTheAudit(afterDraw: wait, post: { [weak self] in self?.posted.append($0) })

    private func wait(_ done: @escaping @MainActor () -> Void) -> @MainActor () -> Void {
        waits += 1
        pending.append(done)
        return { [weak self] in
            self?.cancellations += 1
        }
    }

    func finishNext() {
        guard !pending.isEmpty else { return }
        pending.removeFirst()()
    }
}

@MainActor @Test func steppingAsideAndComingBackWaitForTheFrameBeforeReplying() {
    let harness = GrainHarness()

    #expect(!harness.grain.stepsAside)
    harness.grain.handle(GrainForTheAudit.stepAside)
    #expect(harness.grain.stepsAside)
    #expect(harness.waits == 1)
    #expect(harness.posted == [])

    harness.finishNext()
    #expect(harness.posted == [GrainForTheAudit.steppedAside])

    harness.grain.handle(GrainForTheAudit.comeBack)
    #expect(!harness.grain.stepsAside)
    #expect(harness.waits == 2)
    #expect(harness.posted == [GrainForTheAudit.steppedAside])

    harness.finishNext()
    #expect(harness.posted == [GrainForTheAudit.steppedAside, GrainForTheAudit.cameBack])
}

@MainActor @Test func aRepeatedSignalRepliesAtOnceOnlyWhenNoFrameWaitIsInFlight() {
    let harness = GrainHarness()

    harness.grain.handle(GrainForTheAudit.comeBack)
    #expect(!harness.grain.stepsAside)
    #expect(harness.waits == 0)
    #expect(harness.posted == [GrainForTheAudit.cameBack])

    harness.grain.handle(GrainForTheAudit.stepAside)
    harness.grain.handle(GrainForTheAudit.stepAside)
    #expect(harness.waits == 1)
    #expect(harness.cancellations == 0)
    #expect(harness.posted == [GrainForTheAudit.cameBack], "repeated signal mid-wait must not reply before the draw")

    harness.finishNext()
    #expect(harness.posted == [GrainForTheAudit.cameBack, GrainForTheAudit.steppedAside])

    harness.grain.handle(GrainForTheAudit.stepAside)
    #expect(harness.waits == 1)
    #expect(
        harness.posted == [
            GrainForTheAudit.cameBack, GrainForTheAudit.steppedAside, GrainForTheAudit.steppedAside,
        ])
}

@MainActor @Test func aNewerSignalCancelsAnUnfinishedFrameWaitSoNoStaleReplyIsSent() {
    let harness = GrainHarness()

    harness.grain.handle(GrainForTheAudit.stepAside)
    #expect(harness.waits == 1)
    harness.grain.handle(GrainForTheAudit.comeBack)
    #expect(harness.cancellations == 1)
    #expect(harness.waits == 2)
    #expect(!harness.grain.stepsAside)

    harness.finishNext()
    #expect(harness.posted == [], "superseded wait must not post a stale reply")

    harness.finishNext()
    #expect(harness.posted == [GrainForTheAudit.cameBack])
}

@MainActor @Test func anUnknownSignalChangesNothingAndSendsNoReply() {
    let harness = GrainHarness()

    harness.grain.handle("de.boppin.screens.grain.unknown")
    #expect(!harness.grain.stepsAside)
    #expect(harness.waits == 0)
    #expect(harness.posted == [])
}

@MainActor @Test func aSynchronousFrameWaitRepliesAtOnceWithoutCancellingAfterwards() {
    var cancellations = 0
    var posted: [String] = []
    let grain = GrainForTheAudit(
        afterDraw: { done in
            done()
            return { cancellations += 1 }
        },
        post: { posted.append($0) }
    )

    grain.handle(GrainForTheAudit.stepAside)
    #expect(posted == [GrainForTheAudit.steppedAside])

    grain.handle(GrainForTheAudit.comeBack)
    #expect(cancellations == 0)
    #expect(posted == [GrainForTheAudit.steppedAside, GrainForTheAudit.cameBack])
}
#endif
