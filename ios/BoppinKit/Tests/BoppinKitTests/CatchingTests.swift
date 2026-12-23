import Foundation
import Testing

@testable import BoppinKit

private let deezer = MusicApp(id: "deezer", name: "Deezer")
private let start = Date(timeIntervalSince1970: 1_800_000_000)

private func after(_ seconds: TimeInterval) -> Date { start.addingTimeInterval(seconds) }

/// `background.js` says which of the music apps' sites Safari lets the extension open.
@MainActor
@Test(arguments: [
    (nil, Catching.State.off), ("none", .oneStepLeft), ("some", .oneStepLeft), ("every", .on),
])
func withNoAnswerFromIOSTheRowsStateIsTheNotes(sites: String?, state: Catching.State) {
    let defaults = freshDefaults()
    if let sites { Catching.keepNote(["sites": sites], in: defaults, at: start) }
    let catching = Catching(defaults: defaults) { nil }
    catching.cameToTheFront(at: after(1))
    #expect(catching.state(openingIn: deezer) == state)
}

/// From iOS 26.2 on, iOS says whether Allow Extension is on, also before Safari has started the extension.
@MainActor
@Test(arguments: [
    (nil, false, Catching.State.off), (nil, true, .oneStepLeft), ("none", true, .oneStepLeft),
    ("some", true, .oneStepLeft), ("every", true, .on), ("some", false, .off), ("every", false, .off),
])
func iOSsAnswerTurnsTheRowOffAndTheNoteSaysTheRest(sites: String?, isOn: Bool, state: Catching.State) async throws {
    let defaults = freshDefaults()
    if let sites { Catching.keepNote(["sites": sites], in: defaults, at: start) }
    let catching = Catching(defaults: defaults) { isOn }
    catching.cameToTheFront(at: after(1))
    #expect(await eventually { catching.state(openingIn: deezer) == state })
    try await settled()
    #expect(catching.state(openingIn: deezer) == state)
}

@MainActor @Test func aSlowAnswerFromIOSIsNotWaitedForAndAFailedOneChangesNothing() async throws {
    let defaults = freshDefaults()
    let iOS = HeldCalls<Bool?>()
    let catching = Catching(defaults: defaults) { await iOS.call("") }
    Catching.keepNote(["sites": "none"], in: defaults, at: start)
    catching.cameToTheFront(at: after(1))
    #expect(catching.state(openingIn: deezer) == .oneStepLeft)

    #expect(await eventually { iOS.pending == 1 })
    iOS.answer(1, with: false)
    #expect(await eventually { catching.state(openingIn: deezer) == .off })

    catching.cameToTheFront(at: after(2))
    #expect(await eventually { iOS.pending == 1 })
    iOS.answer(2, with: nil)
    try await settled()
    #expect(catching.state(openingIn: deezer) == .off)
}

/// The extension leaves a note only while it is on.
@MainActor @Test func aNoteLeftAfterIOSSaidOffCountsUntilIOSSaysOffAgain() async {
    let defaults = freshDefaults()
    var iOSSays: Bool? = false
    let catching = Catching(defaults: defaults) { iOSSays }
    Catching.keepNote(["sites": "none"], in: defaults, at: start)
    catching.cameToTheFront(at: after(1))
    #expect(await eventually { catching.state(openingIn: deezer) == .off })

    Catching.keepNote(["sites": "every"], in: defaults, at: after(2))
    iOSSays = nil
    catching.cameToTheFront(at: after(3))
    #expect(catching.state(openingIn: deezer) == .on)

    iOSSays = false
    catching.cameToTheFront(at: after(4))
    #expect(await eventually { catching.state(openingIn: deezer) == .off })
}

/// On iOS 26.2 the question can take 17 s and then fail (#406).
@MainActor @Test func iOSsLastAnswerStillCountsWhenTheBoppinAppStartsAgain() async {
    let defaults = freshDefaults()
    Catching.keepNote(["sites": "every"], in: defaults, at: start)
    let catching = Catching(defaults: defaults) { false }
    catching.cameToTheFront(at: after(1))
    #expect(await eventually { catching.state(openingIn: deezer) == .off })

    let startedAgain = Catching(defaults: defaults) { nil }
    startedAgain.cameToTheFront(at: after(2))
    #expect(startedAgain.state(openingIn: deezer) == .off)
}

@MainActor @Test func anAnswerThatComesAfterANewerOneIsDropped() async throws {
    let iOS = HeldCalls<Bool?>()
    let catching = Catching(defaults: freshDefaults()) { await iOS.call("") }
    catching.cameToTheFront(at: after(1))
    #expect(await eventually { iOS.pending == 1 })
    catching.cameToTheFront(at: after(2))
    #expect(await eventually { iOS.pending == 2 })
    iOS.answer(2, with: true)
    #expect(await eventually { catching.state(openingIn: deezer) == .oneStepLeft })
    iOS.answer(1, with: false)
    try await settled()
    #expect(catching.state(openingIn: deezer) == .oneStepLeft)
}

@MainActor @Test func theStateIsReadAgainEachTimeTheBoppinAppComesToTheFront() {
    let defaults = freshDefaults()
    let catching = Catching(defaults: defaults) { nil }
    catching.cameToTheFront(at: after(1))
    var states = [catching.state(openingIn: deezer)]
    for (second, sites) in ["none", "every", "some", "none"].enumerated() {
        Catching.keepNote(["sites": sites], in: defaults, at: after(Double(second) + 2))
        catching.cameToTheFront(at: after(Double(second) + 2.5))
        states.append(catching.state(openingIn: deezer))
    }
    #expect(states == [.off, .oneStepLeft, .on, .oneStepLeft, .oneStepLeft])
}

@MainActor
@Test(arguments: [
    (nil, [Catching.Step.What.turnOnTheExtension, .allowEverySite], [false, false]),
    ("none", [.turnOnTheExtension, .allowEverySite], [true, false]),
    ("some", [.turnOnTheExtension, .allowTheOtherSites], [true, false]),
    ("every", [.turnOnTheExtension, .allowEverySite], [true, true]),
])
func theSetupPageTicksOffWhatIsDoneAndAsksForAMusicAppFirstWhenNoneIsSaved(
    sites: String?, what: [Catching.Step.What], done: [Bool]
) {
    let defaults = freshDefaults()
    if let sites { Catching.keepNote(["sites": sites], in: defaults, at: start) }
    let catching = Catching(defaults: defaults) { nil }
    catching.cameToTheFront(at: after(1))

    let steps = catching.steps(openingIn: deezer)
    #expect(steps.map(\.what) == what)
    #expect(steps.map(\.isDone) == done)

    let withNoMusicApp = catching.steps(openingIn: nil)
    #expect(withNoMusicApp.map(\.what) == [.pickAMusicApp] + what)
    #expect(withNoMusicApp.map(\.isDone) == [false] + done)
}

/// Catching leaves every page as it is while no music app is saved.
@MainActor @Test func theRowIsNeverOnWithNoSavedMusicApp() {
    let defaults = freshDefaults()
    Catching.keepNote(["sites": "every"], in: defaults, at: start)
    let catching = Catching(defaults: defaults) { nil }
    catching.cameToTheFront(at: after(1))
    #expect(catching.state(openingIn: nil) == .oneStepLeft)
}

@MainActor @Test(arguments: [["address": "https://www.deezer.com/track/908604612"], ["sites": "most"], [:]])
func aMessageThatIsNoNoteLeavesTheEarlierOne(message: [String: String]) {
    let defaults = freshDefaults()
    Catching.keepNote(["sites": "every"], in: defaults, at: start)
    Catching.keepNote(message, in: defaults, at: after(1))
    let catching = Catching(defaults: defaults) { nil }
    catching.cameToTheFront(at: after(2))
    #expect(catching.state(openingIn: deezer) == .on)
}

@MainActor @Test(arguments: [(false, true, Catching.State.on), (true, false, .off)])
func whatWasKeptBeforeTheClockWasSetBackGivesWayToWhatIsNew(said: Bool, says: Bool, state: Catching.State) async {
    let defaults = freshDefaults()
    Catching.keepNote(["sites": "every"], in: defaults, at: after(1_000_000))
    let ahead = Catching(defaults: defaults) { said }
    ahead.cameToTheFront(at: after(1_000_001))
    #expect(await eventually { ahead.state(openingIn: deezer) == (said ? .on : .off) })

    let catching = Catching(defaults: defaults) { says }
    catching.cameToTheFront(at: after(1))
    #expect(await eventually { catching.state(openingIn: deezer) == state })
}
