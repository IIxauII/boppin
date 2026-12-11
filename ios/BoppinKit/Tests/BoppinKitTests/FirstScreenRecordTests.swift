import BoppinKit
import Foundation
import Synchronization
import Testing

// The first screen's record as the wait: where it is, how fast it turns and what its label shows, at rest, while it
// waits, landed and refused, and how it moves between them. Sizes are the spec's, on its 402 × 874 pt iPhone.

private let iPhone = PasteScreenLayout.Screen(width: 402, height: 874, top: 62, bottom: 34)
private let start = Date(timeIntervalSinceReferenceDate: 0)

/// A bop request held until the test answers it.
private final class Held: Sendable {
    private let waiting = Mutex<CheckedContinuation<PasteOutcome, Never>?>(nil)

    func makeBop(_ text: String) async -> PasteOutcome {
        await withCheckedContinuation { asked in waiting.withLock { $0 = asked } }
    }

    var asked: Bool {
        waiting.withLock { $0 != nil }
    }

    func answer(_ outcome: PasteOutcome) {
        let asked = waiting.withLock { held in
            defer { held = nil }
            return held
        }
        asked?.resume(returning: outcome)
    }
}

private func outcome(_ path: String) async throws -> PasteOutcome {
    try await Answers.api(answering: path).makeBop(from: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")
}

private let pickedCover = URL(string: "https://cdn-images.dzcdn.net/images/cover/fd00ebd6d30d7253f813dba3bb1c66a9/250x250-000000-80-0-0.jpg")!
private let link = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"

@Test(arguments: [
    (PasteBox.State.ready, FirstScreenRecord.Place.rest, 2.0),
    (.bopping, .waiting, 25),
    (.refused(.noConnection), .rest, 2),
])
func theRecordRestsTurningSlowlyAndWaitsInTheMiddleTurningFast(state: PasteBox.State, place: FirstScreenRecord.Place, turns: Double) {
    let record = FirstScreenRecord(state, tapped: false, reduceMotion: false)
    #expect(record.place == place)
    #expect(record.turnsPerMinute == turns)
}

@Test func landedTheRecordIsHalfOutOfTheSleeveTurningAsTheBopPagesDoes() async throws {
    guard case .made(let bop, _) = try await outcome("bop/answers/saved/v1/bops/new-song.json") else {
        Issue.record("the saved new song isn't a bop")
        return
    }
    let record = FirstScreenRecord(.made(bop, looking: false), tapped: false, reduceMotion: false)
    #expect(record.place == .sleeve)
    #expect(record.turnsPerMinute == 2)
}

@Test func aTapStillPlaysTheRecordAtRestButNotWhileItWaits() {
    #expect(FirstScreenRecord(.ready, tapped: true, reduceMotion: false).turnsPerMinute == 16)
    #expect(FirstScreenRecord(.bopping, tapped: true, reduceMotion: false).turnsPerMinute == 25)
}

@Test func withReduceMotionTheRecordStandsStillWhereItWaits() {
    let record = FirstScreenRecord(.bopping, tapped: false, reduceMotion: true)
    #expect(record.place == .waiting)
    #expect(record.turnsPerMinute == 0)
    #expect(FirstScreenRecord(.ready, tapped: true, reduceMotion: true).turnsPerMinute == 0)
}

@Test func theRecordWaitsCentredSidewaysAtTheHeightAndSizeItHasInTheSleeve() {
    let sleeve = PasteScreenLayout.sleeve(on: iPhone)
    #expect(abs(sleeve.side - 275) < 0.5, "the sleeve is 275 pt wide")
    #expect(sleeve.y == 144, "the sleeve is 144 pt down")
    #expect(abs((sleeve.x + sleeve.side / 2) - (201 - sleeve.side * 0.1)) < 1e-9, "the sleeve is a tenth of its width left of the middle")

    let waiting = PasteScreenLayout.record(.waiting, on: iPhone)
    let inSleeve = PasteScreenLayout.fullyIn(sleeve)
    #expect(abs(waiting.diameter - 258) < 0.75, "258 pt wide, the size it has in the sleeve")
    #expect(waiting.diameter == inSleeve.diameter)
    #expect(waiting.y == inSleeve.y, "at the height it has in the sleeve")
    #expect(abs(waiting.x + waiting.diameter / 2 - 201) < 1e-9, "centred sideways")
}

@Test func theLandingStarts19ptOutOfTheSleeveAndSlidesAbout40ptToHalfOut() {
    let sleeve = PasteScreenLayout.sleeve(on: iPhone)
    let waiting = PasteScreenLayout.record(.waiting, on: iPhone)
    let halfOut = PasteScreenLayout.record(.sleeve, on: iPhone)
    #expect(halfOut == PasteScreenLayout.halfOut(of: sleeve))
    #expect(abs((waiting.x + waiting.diameter) - (sleeve.x + sleeve.side) - 19) < 0.5)
    #expect(abs(halfOut.x - waiting.x - 40) < 0.5)
    #expect(halfOut.y == waiting.y)
}

@Test func theRecordAtRestStaysWhereTheFirstScreenHasIt() {
    #expect(PasteScreenLayout.record(.rest, on: iPhone) == PasteScreenLayout.record(on: iPhone))
}

@Test func whileItWaitsTheWordmarkIsInTheTopRow() {
    #expect(PasteScreenLayout(screen: iPhone, bottomInset: 34, waiting: true).wordmark == .topRow)
    #expect(PasteScreenLayout(screen: iPhone, bottomInset: 34, waiting: false).wordmark == .rest)
}

@Test func theLandingSlidesToHalfOutGoesALittleFurtherInAndComesBackOutToRest() throws {
    let sleeve = PasteScreenLayout.sleeve(on: iPhone)
    let waiting = PasteScreenLayout.record(.waiting, on: iPhone)
    let halfOut = PasteScreenLayout.halfOut(of: sleeve)
    #expect(RecordMotion.landing(at: 0, from: waiting, into: sleeve) == waiting)
    #expect(RecordMotion.landing(at: RecordMotion.landingLasts, from: waiting, into: sleeve) == halfOut)

    let xs = stride(from: 0.0, through: RecordMotion.landingLasts, by: 1.0 / 60).map { RecordMotion.landing(at: $0, from: waiting, into: sleeve).x }
    let turnsBack = try #require(xs.indices.dropLast().first { xs[$0] > xs[$0 + 1] }, "it never went back in")
    let deepest = try #require(xs[turnsBack...].min())
    let bounce = xs[turnsBack] - deepest
    #expect(bounce > 0.04 * halfOut.diameter && bounce <= 0.06 * halfOut.diameter, "it goes back in by about 6% of its width, about 15 pt")
    #expect(xs.allSatisfy { $0 <= halfOut.x + 0.01 }, "it never goes past half out")
}

@Test func theMovesFollowBoppinDesCurve() {
    #expect(RecordMotion.curve(0) == 0)
    #expect(RecordMotion.curve(1) == 1)
    let values = stride(from: 0.0, through: 1, by: 0.01).map(RecordMotion.curve)
    #expect(zip(values, values.dropFirst()).allSatisfy { $0 <= $1 })
    // cubic-bezier(.2,.8,.2,1) is most of the way there by half time.
    #expect(RecordMotion.curve(0.5) > 0.9)
}

@Test func theRiseTakes065sAndARefusalTurnsTheRecordRoundFromWhereverItIs() {
    let rest = PasteScreenLayout.record(.rest, on: iPhone)
    let waiting = PasteScreenLayout.record(.waiting, on: iPhone)
    let rise = RecordGlide.still(rest).turned(to: waiting, at: start, reduceMotion: false)
    #expect(rise.duration == 0.65)
    #expect(rise.place(at: start) == rest)
    #expect(rise.place(at: start + 0.65) == waiting)
    #expect(rise.opacity(at: start + 0.3) == 1)

    let midway = rise.place(at: start + 0.1)
    #expect(midway != rest && midway != waiting)
    let back = rise.turned(to: rest, at: start + 0.1, reduceMotion: false)
    #expect(back.place(at: start + 0.1) == midway, "it turns round where it is, not from where it waits")
    #expect(back.place(at: start + 0.8) == rest)
    #expect(back.ended(at: start + 0.8))
    #expect(!back.ended(at: start + 0.7))
}

@Test func withReduceMotionTheRecordFadesOutWhereItRestsAndInWhereItWaits() {
    let rest = PasteScreenLayout.record(.rest, on: iPhone)
    let waiting = PasteScreenLayout.record(.waiting, on: iPhone)
    let fade = RecordGlide.still(rest).turned(to: waiting, at: start, reduceMotion: true)
    #expect(fade.place(at: start + 0.1) == rest, "it doesn't fly")
    #expect(abs(fade.opacity(at: start + 0.075) - 0.5) < 1e-9)
    #expect(fade.opacity(at: start + 0.15) == 0)
    #expect(fade.place(at: start + 0.16) == waiting)
    #expect(fade.opacity(at: start + 0.3) == 1)
    let positions = stride(from: 0.0, through: 0.3, by: 0.01).map { fade.place(at: start + $0) }
    #expect(positions.allSatisfy { $0 == rest || $0 == waiting }, "never anywhere between")
}

@MainActor @Test func aPickedSuggestionsCoverIsTheLabelAtThePickAndARefusalTakesItOff() async throws {
    let held = Held()
    let box = PasteBox(makeBop: held.makeBop, pause: .zero, sleep: { _ in try await Task.sleep(for: .seconds(60)) })
    #expect(box.label == nil)
    box.text = "never gonna"
    let pick = Task { await box.pick(link, cover: pickedCover) }
    #expect(await eventually { held.asked })
    #expect(box.state == .bopping)
    #expect(box.label == pickedCover)

    held.answer(try await outcome("paste/answers/saved/v1/bops/look-failed.json"))
    await pick.value
    #expect(box.state.refusal != nil)
    #expect(box.label == nil)

    let again = Task { await box.tryAgain() }
    #expect(await eventually { held.asked })
    #expect(box.label == pickedCover, "Try again is the pick again")
    held.answer(try await outcome("bop/answers/saved/v1/bops/new-song.json"))
    await again.value
    #expect(box.state.made != nil)
    #expect(box.label == pickedCover, "the label stays the pick's as it lands")

    box.leftBopPage()
    #expect(box.label == nil, "back on the first screen the record has boppin's label")
}

@MainActor @Test func aPastedLinksCoverIsTheLabelWhenTheBopLands() async throws {
    let held = Held()
    let box = PasteBox(makeBop: held.makeBop, pause: .zero, sleep: { _ in try await Task.sleep(for: .seconds(60)) })
    box.text = link
    let paste = Task { await box.changed(from: "", to: link) }
    #expect(await eventually { held.asked })
    #expect(box.label == nil, "no cover while a paste waits")

    let landed = try await outcome("bop/answers/saved/v1/bops/new-song.json")
    held.answer(landed)
    await paste.value
    guard case .made(let bop, _) = landed else {
        Issue.record("the saved new song isn't a bop")
        return
    }
    #expect(bop.cover != nil)
    #expect(box.label == bop.cover)
}
