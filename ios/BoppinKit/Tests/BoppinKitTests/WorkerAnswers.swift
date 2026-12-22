import BoppinKit
import Foundation
import Synchronization

final class WorkerAnswers: Sendable {
    typealias Answer = Result<(Data, URLResponse), any Error>

    private struct Held {
        var count = 0
        var waiting: [Int: CheckedContinuation<(Data, URLResponse), any Error>] = [:]
        var answers: [Int: Answer] = [:]
    }

    private let held = Mutex(Held())

    func transport(_ request: URLRequest) async throws -> (Data, URLResponse) {
        let number = held.withLock { held in
            held.count += 1
            return held.count
        }
        return try await withCheckedThrowingContinuation { waiting in
            let answer = held.withLock { held -> Answer? in
                if let answer = held.answers.removeValue(forKey: number) { return answer }
                held.waiting[number] = waiting
                return nil
            }
            if let answer { waiting.resume(with: answer) }
        }
    }

    func answer(_ number: Int, with answer: Answer) {
        let waiting = held.withLock { held -> CheckedContinuation<(Data, URLResponse), any Error>? in
            if let waiting = held.waiting.removeValue(forKey: number) { return waiting }
            held.answers[number] = answer
            return nil
        }
        waiting?.resume(with: answer)
    }

    func answerAll() {
        let waiting = held.withLock { held in
            defer { held.waiting = [:] }
            return Array(held.waiting.values)
        }
        for one in waiting { one.resume(throwing: URLError(.cancelled)) }
    }

    var count: Int {
        held.withLock { $0.count }
    }

    static func saved(_ path: String) throws -> Answer {
        let (status, body) = try Answers.answer(path)
        return answered(body, status: status)
    }

    static func answered(_ body: Data, status: Int = 200) -> Answer {
        .success(
            (
                body,
                HTTPURLResponse(url: BuildSettings.boppinDe, statusCode: status, httpVersion: nil, headerFields: nil)!
            ))
    }

    static var offline: Answer {
        .failure(URLError(.notConnectedToInternet))
    }
}
