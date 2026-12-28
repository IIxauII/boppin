import BoppinKit
import Foundation
import Synchronization
import Testing

#if canImport(ImageIO)
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
#endif

private struct CoverCase: Decodable {
    struct Answer: Decodable {
        let atS: Double
        let comes: String
    }

    let `for`: String
    let address: Bool
    let then: [Answer]
    let atS: Double
    let shows: String
    let tries: Int
}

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

    func answer(withCover: Bool) {
        let waiting = held.withLock { $0.waiting.isEmpty ? nil : $0.waiting.removeFirst() }
        if withCover {
            waiting?.resume(returning: 1)
        } else {
            waiting?.resume(throwing: URLError(.badServerResponse))
        }
    }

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

@MainActor @Test(.timeLimit(.minutes(1))) func coversAreTriedAsTheCoversRuleCasesSay() async throws {
    let cases: [CoverCase] = try Answers.ruleCases("bop/cases/covers.json")
    #expect(cases.count >= 15)
    let url = URL(string: "https://cdn-images.dzcdn.net/images/cover/x/250x250.jpg")!
    let shows: [String: CoverTries.Shows] = [
        "the empty sleeve": .emptySleeve, "the drawn record": .drawnRecord, "the cover": .cover,
    ]

    for rule in cases {
        let says =
            "\(rule.for), \(rule.address ? "an address" : "no address"), \(rule.then.map(\.comes)) by \(rule.atS) s"
        let place: CoverTries.Place = rule.for == "Suggestion" ? .suggestion : .sleeve
        let tries = Tries()
        let moments = Moments()
        defer { tries.failAll() }
        if rule.address {
            Task {
                let picture = await CoverTries.load(
                    url, tries: { CoverTries.tries(place) }, fetch: { try await tries.fetch($0) }, sleep: moments.sleep)
                tries.end(picture)
            }
            #expect(await eventually { tries.pending == 1 }, "\(says): no first try")
        }
        // A clock moved on before the wait for the next try has started would leave that wait without an end.
        let loadAtRest: @MainActor () -> Bool = {
            !rule.address || tries.pending == 1 || !moments.waiting.isEmpty || tries.ended != nil
        }

        for answer in rule.then {
            moments.pass(to: at(answer.atS))
            #expect(await eventually { tries.pending == 1 }, "\(says): no try to answer at \(answer.atS) s")
            tries.answer(withCover: answer.comes == "the cover")
            #expect(
                await eventually(loadAtRest),
                "\(says): neither a try nor a wait nor an end after the answer at \(answer.atS) s")
        }
        moments.pass(to: at(rule.atS))
        #expect(await eventually(loadAtRest), "\(says): neither a try nor a wait nor an end at \(rule.atS) s")
        // Time for a try that shouldn't come to show.
        try await settled()

        #expect(tries.count == rule.tries, "\(says)")
        let ended = tries.ended
        let picture = ended ?? nil
        let shown = CoverTries.shows(
            place, address: rule.address, loaded: picture != nil, failed: ended != nil && picture == nil)
        #expect(shown == shows[rule.shows], "\(says)")
    }
}

@MainActor @Test(.timeLimit(.minutes(1)), arguments: [false, true])
func aSleeveAskedForWhileOrAfterItsSuggestionsCoverFailsGetsAllItsTries(afterItFailed: Bool) async throws {
    let url = URL(string: "https://cdn-images.dzcdn.net/images/cover/x/250x250.jpg")!
    let tries = Tries()
    let moments = Moments()
    defer { tries.failAll() }
    let covers = CoverLoads<Int>(fetch: { try await tries.fetch($0) }, sleep: moments.sleep)
    covers.load(url, for: .suggestion)
    #expect(await eventually { tries.pending == 1 })
    if afterItFailed {
        tries.answer(withCover: false)
        #expect(await eventually { covers.shows(url, for: .suggestion) == .drawnRecord })
    }
    covers.load(url, for: .sleeve)
    #expect(await eventually { tries.pending == 1 })
    for failed in 1..<Look.Rules.sleeveCoverTries {
        tries.answer(withCover: false)
        let next = Duration.seconds(Look.Rules.sleeveCoverApart) * failed
        #expect(await eventually { moments.waiting.contains(next) }, "no try to come after \(failed)")
        moments.pass(to: next)
        #expect(await eventually { tries.pending == 1 })
    }
    tries.answer(withCover: true)
    #expect(await eventually { covers.picture(url) == 1 })
    #expect(tries.count == Look.Rules.sleeveCoverTries + (afterItFailed ? Look.Rules.suggestionCoverTries : 0))
}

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

@MainActor @Test(.timeLimit(.minutes(1)))
func coverLoadsEvictsLeastRecentlyUsedPicturesBeyondItsLimitAndClearsOnDemand() async throws {
    let urls = (1...3).map { URL(string: "https://cdn-images.dzcdn.net/images/cover/\($0)/250x250.jpg")! }
    let covers = CoverLoads<Int>(
        limit: 2,
        fetch: { url in Int(url.pathComponents[3]) ?? 0 },
        sleep: Moments().sleep)
    covers.load(urls[0], for: .suggestion)
    covers.load(urls[1], for: .suggestion)
    #expect(await eventually { covers.picture(urls[0]) == 1 && covers.picture(urls[1]) == 2 })

    // Touch urls[0] so urls[1] becomes the least recently used entry.
    #expect(covers.picture(urls[0]) == 1)
    covers.load(urls[2], for: .suggestion)
    #expect(await eventually { covers.picture(urls[2]) == 3 })
    #expect(covers.picture(urls[0]) == 1)
    #expect(covers.picture(urls[1]) == nil)

    covers.clear()
    #expect(covers.picture(urls[0]) == nil)
    #expect(covers.picture(urls[2]) == nil)
}

#if canImport(ImageIO)
private func pngData(width: Int, height: Int) throws -> Data {
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    let context = try #require(
        CGContext(
            data: nil,
            width: width,
            height: height,
            bitsPerComponent: 8,
            bytesPerRow: 0,
            space: colorSpace,
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        ))
    let cgImage = try #require(context.makeImage())
    let data = NSMutableData()
    let destination = try #require(
        CGImageDestinationCreateWithData(data as CFMutableData, UTType.png.identifier as CFString, 1, nil))
    CGImageDestinationAddImage(destination, cgImage, nil)
    #expect(CGImageDestinationFinalize(destination))
    return data as Data
}

@Test func coverImageDownsamplesLargeImagesAndRejectsOversizedData() throws {
    let large = try pngData(width: 1200, height: 1200)
    let downsampled = try #require(CoverImage.downsample(large, maxPixelSize: 600))
    #expect(downsampled.width == 600)
    #expect(downsampled.height == 600)
    #expect(CoverImage.downsample(Data("not an image".utf8)) == nil)
    #expect(CoverImage.downsample(Data(repeating: 0, count: CoverImage.maxBytes + 1)) == nil)
}
#endif
