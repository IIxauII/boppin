import BoppinKit
import Foundation
import Synchronization
import Testing

private struct CoverCases: Decodable {
    struct Answer: Decodable {
        let atS: Double
        let comes: String
    }

    struct Case: Decodable {
        let builds: [String]
        let `for`: String
        let address: Bool
        let then: [Answer]
        let atS: Double
        let shows: String
        let tries: Int
    }

    let cases: [Case]
}

/// Each try of a cover, held until the test answers it, and what the tries came to once they ended.
private final class Tries: Sendable {
    private struct Held {
        var count = 0
        var waiting: [CheckedContinuation<Int, any Error>] = []
        var ended: Int?? = nil
    }

    private let held = Mutex(Held())

    func fetch(_ url: URL) async throws -> Int {
        try await withCheckedThrowingContinuation { waiting in
            held.withLock { held in
                held.count += 1
                held.waiting.append(waiting)
            }
        }
    }

    /// Answers the oldest try still held with the cover, or fails it.
    func answer(withCover: Bool) {
        let waiting = held.withLock { $0.waiting.isEmpty ? nil : $0.waiting.removeFirst() }
        if withCover {
            waiting?.resume(returning: 1)
        } else {
            waiting?.resume(throwing: URLError(.badServerResponse))
        }
    }

    /// Fails every try still held, so none is left hanging when the test ends.
    func failAll() {
        let waiting = held.withLock { held in
            defer { held.waiting = [] }
            return held.waiting
        }
        for one in waiting { one.resume(throwing: URLError(.cancelled)) }
    }

    func end(_ picture: Int?) {
        held.withLock { $0.ended = .some(picture) }
    }

    var count: Int { held.withLock { $0.count } }
    var pending: Int { held.withLock { $0.waiting.count } }
    var ended: Int?? { held.withLock { $0.ended } }
}

private func at(_ seconds: Double) -> Duration {
    .milliseconds(Int((seconds * 1000).rounded()))
}

/// The rule cases boppin.de's covers are tested against: a Suggestion's tried once with the empty sleeve while it loads,
/// the Bop page's sleeve's twice, 2 s apart, with the drawn record until it comes; each try answered at the cases'
/// moments on the test's own clock.
@MainActor @Test(.timeLimit(.minutes(1))) func coversAreTriedAsTheCoversRuleCasesSay() async throws {
    let file = Answers.libs.appending(path: "bop/cases/covers.json")
    let cases = try JSONDecoder().decode(CoverCases.self, from: Data(contentsOf: file)).cases.filter { $0.builds.contains("ios") }
    #expect(cases.count >= 15)
    let url = URL(string: "https://cdn-images.dzcdn.net/images/cover/x/250x250.jpg")!
    let shows: [String: CoverTries.Shows] = ["the empty sleeve": .emptySleeve, "the drawn record": .drawnRecord, "the cover": .cover]

    for rule in cases {
        let says = "\(rule.for), \(rule.address ? "an address" : "no address"), \(rule.then.map(\.comes)) by \(rule.atS) s"
        let place: CoverTries.Place = rule.for == "Suggestion" ? .suggestion : .sleeve
        let tries = Tries()
        let moments = Moments()
        defer { tries.failAll() }
        if rule.address {
            Task {
                let picture = await CoverTries.load(url, tries: { CoverTries.tries(place) }, fetch: { try await tries.fetch($0) }, sleep: moments.sleep)
                tries.end(picture)
            }
            #expect(await eventually { tries.pending == 1 }, "\(says): no first try")
        }

        for answer in rule.then {
            moments.pass(to: at(answer.atS))
            #expect(await eventually { tries.pending == 1 }, "\(says): no try to answer at \(answer.atS) s")
            tries.answer(withCover: answer.comes == "the cover")
            #expect(await eventually { tries.pending == 0 })
            try await Task.sleep(for: .milliseconds(20))
        }
        moments.pass(to: at(rule.atS))
        _ = await eventually { tries.count == rule.tries }
        try await Task.sleep(for: .milliseconds(20))

        #expect(tries.count == rule.tries, "\(says)")
        let ended = tries.ended
        let picture = ended ?? nil
        let shown = CoverTries.shows(place, address: rule.address, loaded: picture != nil, failed: ended != nil && picture == nil)
        #expect(shown == shows[rule.shows], "\(says)")
    }
}

/// A Suggestion picked while its cover still loads: its bop's sleeve tries the cover twice all the same.
@MainActor @Test(.timeLimit(.minutes(1))) func aSleeveAskedForWhileItsSuggestionsCoverLoadsIsTriedTwice() async throws {
    let url = URL(string: "https://cdn-images.dzcdn.net/images/cover/x/250x250.jpg")!
    let tries = Tries()
    let moments = Moments()
    defer { tries.failAll() }
    let covers = CoverLoads<Int>(fetch: { try await tries.fetch($0) }, sleep: moments.sleep)
    covers.load(url, for: .suggestion)
    #expect(await eventually { tries.pending == 1 })
    covers.load(url, for: .sleeve)
    tries.answer(withCover: false)
    let apart = Duration.seconds(Look.Rules.sleeveCoverApart)
    #expect(await eventually { moments.waiting.contains(apart) }, "no second try to come")
    moments.pass(to: apart)
    #expect(await eventually { tries.pending == 1 })
    tries.answer(withCover: true)
    #expect(await eventually { covers.picture(url) == 1 })
    #expect(tries.count == 2)
}

/// A cover that failed is tried again by the next Suggestions or Bop page that shows it, not by the one it failed for.
@MainActor @Test(.timeLimit(.minutes(1))) func aCoverThatFailedIsTriedAgainOnlyForANewShowing() async throws {
    let url = URL(string: "https://cdn-images.dzcdn.net/images/cover/x/250x250.jpg")!
    let tries = Tries()
    defer { tries.failAll() }
    let covers = CoverLoads<Int>(fetch: { try await tries.fetch($0) }, sleep: Moments().sleep)
    covers.load(url, for: .suggestion)
    #expect(await eventually { tries.pending == 1 })
    tries.answer(withCover: false)
    #expect(await eventually { covers.shows(url, for: .suggestion) == .drawnRecord })
    covers.load(url, for: .suggestion)
    #expect(covers.shows(url, for: .suggestion) == .drawnRecord)
    covers.loadAnew(url, for: .suggestion)
    #expect(await eventually { tries.pending == 1 })
    tries.answer(withCover: true)
    #expect(await eventually { covers.picture(url) == 1 })
    #expect(tries.count == 2)
}
