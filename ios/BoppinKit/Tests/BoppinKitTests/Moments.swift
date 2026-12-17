import BoppinKit
import Foundation
import Synchronization

/// The clock in a test of the Share card or Open in boppin: each wait holds until the test lets that much time pass,
/// counted from the first wait's start.
final class Moments: Sendable {
    private struct Waiting {
        let id: Int
        let until: Duration
        let wake: CheckedContinuation<Void, any Error>
    }

    private struct Timeline {
        var time = Duration.zero
        var lastID = 0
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
                        now.waiting.append(Waiting(id: id, until: now.time + duration, wake: wake))
                    }
                }
            }
        } onCancel: {
            // Cancelled before it was waiting, the wait throws as soon as it starts.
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

    /// Lets time pass up to `time`, waking each wait that ends by then.
    func pass(to time: Duration) {
        let woken = timeline.withLock { now in
            now.time = time
            let woken = now.waiting.filter { $0.until <= time }
            now.waiting.removeAll { $0.until <= time }
            return woken
        }
        for waiting in woken { waiting.wake.resume() }
    }

    /// How long each wait still waiting waits, from the start.
    var waiting: [Duration] {
        timeline.withLock { $0.waiting.map(\.until).sorted() }
    }
}

/// Into a wait for a bop, when the test's clock has it taking a while and giving up.
enum IntoTheWait {
    static let takingAWhile = Duration.seconds(Look.Rules.takingAWhile)
    static let givesUp = Duration.seconds(Look.Rules.giveUp)
}

/// Waits in real time, at most 5 s, for what the Share card or Open in boppin does on a task of its own.
@MainActor func eventually(_ done: @MainActor () -> Bool) async -> Bool {
    for _ in 0..<5000 where !done() {
        try? await Task.sleep(for: .milliseconds(1))
    }
    return done()
}
