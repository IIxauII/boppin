import Synchronization

final class HeldCalls<Answer: Sendable>: Sendable {
    private struct Held {
        var texts: [String] = []
        var waiting: [Int: CheckedContinuation<Answer, Never>] = [:]
        var answers: [Int: Answer] = [:]
    }

    private let held = Mutex(Held())

    func call(_ text: String) async -> Answer {
        let number = held.withLock { held in
            held.texts.append(text)
            return held.texts.count
        }
        return await withCheckedContinuation { waiting in
            let answer = held.withLock { held -> Answer? in
                if let answer = held.answers.removeValue(forKey: number) { return answer }
                held.waiting[number] = waiting
                return nil
            }
            if let answer { waiting.resume(returning: answer) }
        }
    }

    func answer(_ number: Int, with answer: Answer) {
        let waiting = held.withLock { held -> CheckedContinuation<Answer, Never>? in
            if let waiting = held.waiting.removeValue(forKey: number) { return waiting }
            held.answers[number] = answer
            return nil
        }
        waiting?.resume(returning: answer)
    }

    func answerAll(with answer: Answer) {
        let waiting = held.withLock { held in
            defer { held.waiting = [:] }
            return Array(held.waiting.values)
        }
        for one in waiting { one.resume(returning: answer) }
    }

    var texts: [String] {
        held.withLock { $0.texts }
    }

    var pending: Int {
        held.withLock { $0.waiting.count }
    }

    func isPending(_ number: Int) -> Bool {
        held.withLock { $0.waiting[number] != nil }
    }
}
