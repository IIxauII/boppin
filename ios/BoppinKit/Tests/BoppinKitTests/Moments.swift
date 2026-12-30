import BoppinKit
import Foundation
import Synchronization

final class Moments: Sendable {
    private struct Waiting {
        let id: Int
        let until: Duration
        let wake: CheckedContinuation<Void, any Error>
    }

    private struct Timeline {
        var time = Duration.zero
        var lastID = 0
        var started = 0
        var waiting: [Waiting] = []
        var cancelled: Set<Int> = []
    }

    private let timeline = Mutex(Timeline())

    func sleep(_ duration: Duration) async throws {
        let id = timeline.withLock { now in
            now.lastID += 1
            return now.lastID
        }
        try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { (wake: CheckedContinuation<Void, any Error>) in
                timeline.withLock { now in
                    if now.cancelled.contains(id) {
                        wake.resume(throwing: CancellationError())
                    } else {
                        now.started += 1
                        now.waiting.append(Waiting(id: id, until: now.time + duration, wake: wake))
                    }
                }
            }
        } onCancel: {
            // The cancellation can come before the wait has started.
            let waiting = timeline.withLock { now -> Waiting? in
                guard let index = now.waiting.firstIndex(where: { $0.id == id }) else {
                    now.cancelled.insert(id)
                    return nil
                }
                return now.waiting.remove(at: index)
            }
            waiting?.wake.resume(throwing: CancellationError())
        }
    }

    @discardableResult func pass(to time: Duration) -> Int {
        let woken = timeline.withLock { now in
            now.time = time
            let woken = now.waiting.filter { $0.until <= time }
            now.waiting.removeAll { $0.until <= time }
            return woken
        }
        for waiting in woken { waiting.wake.resume() }
        return woken.count
    }

    var sleepCount: Int {
        timeline.withLock { $0.started }
    }

    var waiting: [Duration] {
        timeline.withLock { $0.waiting.map(\.until).sorted() }
    }
}

enum IntoTheWait {
    static let takingAWhile = Duration.seconds(Look.Rules.takingAWhile)
    static let givesUp = Duration.seconds(Look.Rules.giveUp)
}

@MainActor func eventually(_ done: @MainActor () -> Bool) async -> Bool {
    for _ in 0..<64 where !done() {
        await Task.yield()
    }
    for _ in 0..<5000 where !done() {
        try? await Task.sleep(for: .milliseconds(1))
    }
    return done()
}

func settled() async throws {
    try await Task.sleep(for: .milliseconds(20))
}
