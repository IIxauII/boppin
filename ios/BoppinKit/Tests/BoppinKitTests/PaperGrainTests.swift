#if DEBUG
import Foundation
import Synchronization
import Testing

@testable import BoppinKit

@MainActor private final class FrameDraws {
    private(set) var waits = 0
    private(set) var cancellations = 0
    private var pending: [@MainActor () -> Void] = []

    func wait(_ done: @escaping @MainActor () -> Void) -> @MainActor () -> Void {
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
    let draws = FrameDraws()
    let posted = Mutex<[String]>([])
    let grain = GrainForTheAudit(
        afterDraw: draws.wait,
        post: { name in posted.withLock { $0.append(name) } }
    )

    #expect(!grain.stepsAside)
    grain.handle(GrainForTheAudit.stepAside)
    #expect(grain.stepsAside)
    #expect(draws.waits == 1)
    #expect(posted.withLock { $0 } == [])

    draws.finishNext()
    #expect(posted.withLock { $0 } == [GrainForTheAudit.steppedAside])

    grain.handle(GrainForTheAudit.comeBack)
    #expect(!grain.stepsAside)
    #expect(draws.waits == 2)
    #expect(posted.withLock { $0 } == [GrainForTheAudit.steppedAside])

    draws.finishNext()
    #expect(posted.withLock { $0 } == [GrainForTheAudit.steppedAside, GrainForTheAudit.cameBack])
}

@MainActor @Test func aRepeatedSignalRepliesAtOnceWithoutWaitingForAnotherFrame() {
    let draws = FrameDraws()
    let posted = Mutex<[String]>([])
    let grain = GrainForTheAudit(
        afterDraw: draws.wait,
        post: { name in posted.withLock { $0.append(name) } }
    )

    grain.handle(GrainForTheAudit.comeBack)
    #expect(!grain.stepsAside)
    #expect(draws.waits == 0)
    #expect(posted.withLock { $0 } == [GrainForTheAudit.cameBack])

    grain.handle(GrainForTheAudit.stepAside)
    draws.finishNext()
    grain.handle(GrainForTheAudit.stepAside)
    #expect(draws.waits == 1)
    #expect(
        posted.withLock { $0 } == [
            GrainForTheAudit.cameBack, GrainForTheAudit.steppedAside, GrainForTheAudit.steppedAside,
        ])
}

@MainActor @Test func aNewerSignalCancelsAnUnfinishedFrameWaitSoNoStaleReplyIsSent() {
    let draws = FrameDraws()
    let posted = Mutex<[String]>([])
    let grain = GrainForTheAudit(
        afterDraw: draws.wait,
        post: { name in posted.withLock { $0.append(name) } }
    )

    grain.handle(GrainForTheAudit.stepAside)
    #expect(draws.waits == 1)
    grain.handle(GrainForTheAudit.comeBack)
    #expect(draws.cancellations == 1)
    #expect(draws.waits == 2)
    #expect(!grain.stepsAside)

    draws.finishNext()
    #expect(posted.withLock { $0 } == [], "superseded wait must not post a stale reply")

    draws.finishNext()
    #expect(posted.withLock { $0 } == [GrainForTheAudit.cameBack])
}

@MainActor @Test func anUnknownSignalChangesNothingAndSendsNoReply() {
    let draws = FrameDraws()
    let posted = Mutex<[String]>([])
    let grain = GrainForTheAudit(
        afterDraw: draws.wait,
        post: { name in posted.withLock { $0.append(name) } }
    )

    grain.handle("de.boppin.screens.grain.unknown")
    #expect(!grain.stepsAside)
    #expect(draws.waits == 0)
    #expect(posted.withLock { $0 } == [])
}

@MainActor @Test func aSynchronousFrameWaitRepliesAtOnceWithoutCancellingAfterwards() {
    var cancellations = 0
    let posted = Mutex<[String]>([])
    let grain = GrainForTheAudit(
        afterDraw: { done in
            done()
            return { cancellations += 1 }
        },
        post: { name in posted.withLock { $0.append(name) } }
    )

    grain.handle(GrainForTheAudit.stepAside)
    #expect(posted.withLock { $0 } == [GrainForTheAudit.steppedAside])

    grain.handle(GrainForTheAudit.comeBack)
    #expect(cancellations == 0)
    #expect(posted.withLock { $0 } == [GrainForTheAudit.steppedAside, GrainForTheAudit.cameBack])
}
#endif
