import Foundation
import Testing

@testable import BoppinKit

private let deezer = MusicApp(id: "deezer", name: "Deezer")
private let start = Date(timeIntervalSince1970: 1_800_000_000)

private func after(_ seconds: TimeInterval) -> Date { start.addingTimeInterval(seconds) }

private func withNote(_ sites: String) -> UserDefaults {
    let defaults = freshDefaults()
    Catching.keepNote(["sites": sites], in: defaults, at: start)
    return defaults
}

extension Catching {
    fileprivate var done: [Bool] { steps.map(\.isDone) }
}

/// `background.js` says which of the music apps' sites Safari lets the extension open.
@MainActor
@Test(arguments: [
    (nil, [false, false]), ("none", [true, false]), ("some", [true, false]), ("every", [true, true]),
])
func withNoAnswerFromIOSTheNoteSaysWhichStepsAreDone(sites: String?, done: [Bool]) {
    let defaults = freshDefaults()
    if let sites { Catching.keepNote(["sites": sites], in: defaults, at: start) }
    let catching = Catching(defaults: defaults) { nil }
    catching.cameToTheFront(at: after(1))
    #expect(catching.done == done)
}

/// From iOS 26.2 on, iOS says whether Allow Extension is on, also before Safari has started the extension.
@MainActor
@Test(arguments: [
    (nil, false, [false, false]), (nil, true, [true, false]), ("none", true, [true, false]),
    ("some", true, [true, false]), ("every", true, [true, true]), ("some", false, [false, false]),
    ("every", false, [false, false]),
])
func iOSsAnswerSaysWhetherTheFirstStepIsDoneAndTheNoteTheSecond(sites: String?, isOn: Bool, done: [Bool]) async throws {
    let defaults = freshDefaults()
    if let sites { Catching.keepNote(["sites": sites], in: defaults, at: start) }
    let catching = Catching(defaults: defaults) { isOn }
    catching.cameToTheFront(at: after(1))
    #expect(await eventually { catching.done == done })
    try await settled()
    #expect(catching.done == done)
}

@MainActor @Test func aSlowAnswerFromIOSIsNotWaitedForAndAFailedOneChangesNothing() async throws {
    let defaults = freshDefaults()
    let iOS = HeldCalls<Bool?>()
    let catching = Catching(defaults: defaults) { await iOS.call("") }
    Catching.keepNote(["sites": "none"], in: defaults, at: start)
    catching.cameToTheFront(at: after(1))
    #expect(catching.done == [true, false])

    #expect(await eventually { iOS.pending == 1 })
    iOS.answer(1, with: false)
    #expect(await eventually { catching.done == [false, false] })

    catching.cameToTheFront(at: after(2))
    #expect(await eventually { iOS.pending == 1 })
    iOS.answer(2, with: nil)
    try await settled()
    #expect(catching.done == [false, false])
}

/// The extension leaves a note only while it is on.
@MainActor @Test func aNoteLeftAfterIOSSaidOffCountsUntilIOSSaysOffAgain() async {
    let defaults = freshDefaults()
    var iOSSays: Bool? = false
    let catching = Catching(defaults: defaults) { iOSSays }
    Catching.keepNote(["sites": "none"], in: defaults, at: start)
    catching.cameToTheFront(at: after(1))
    #expect(await eventually { catching.done == [false, false] })

    Catching.keepNote(["sites": "every"], in: defaults, at: after(2))
    iOSSays = nil
    catching.cameToTheFront(at: after(3))
    #expect(catching.done == [true, true])

    iOSSays = false
    catching.cameToTheFront(at: after(4))
    #expect(await eventually { catching.done == [false, false] })
}

/// On iOS 26.2 the question can take 17 s and then fail (#406).
@MainActor @Test func iOSsLastAnswerStillCountsWhenTheBoppinAppStartsAgain() async {
    let defaults = withNote("every")
    let catching = Catching(defaults: defaults) { false }
    catching.cameToTheFront(at: after(1))
    #expect(await eventually { catching.done == [false, false] })

    let startedAgain = Catching(defaults: defaults) { nil }
    startedAgain.cameToTheFront(at: after(2))
    #expect(startedAgain.done == [false, false])
}

@MainActor @Test func anAnswerThatComesAfterANewerOneIsDropped() async throws {
    let iOS = HeldCalls<Bool?>()
    let catching = Catching(defaults: freshDefaults()) { await iOS.call("") }
    catching.cameToTheFront(at: after(1))
    #expect(await eventually { iOS.pending == 1 })
    catching.cameToTheFront(at: after(2))
    #expect(await eventually { iOS.pending == 2 })
    iOS.answer(2, with: true)
    #expect(await eventually { catching.done == [true, false] })
    iOS.answer(1, with: false)
    try await settled()
    #expect(catching.done == [true, false])
}

@MainActor @Test func theStateIsReadAgainEachTimeTheBoppinAppComesToTheFront() {
    let defaults = freshDefaults()
    let catching = Catching(defaults: defaults) { nil }
    catching.cameToTheFront(at: after(1))
    var isOn = [catching.isOn(openingIn: deezer)]
    for (second, sites) in ["none", "every", "some", "none"].enumerated() {
        Catching.keepNote(["sites": sites], in: defaults, at: after(Double(second) + 2))
        catching.cameToTheFront(at: after(Double(second) + 2.5))
        isOn.append(catching.isOn(openingIn: deezer))
    }
    #expect(isOn == [false, false, true, true, false])
}

@MainActor
@Test(arguments: [
    ("none", Catching.Step.What.allowEverySite, false), ("some", .allowTheOtherSites, true),
    ("every", .allowEverySite, true),
])
func theSwitchWorksOnceTheExtensionMayOpenAnySite(sites: String, second: Catching.Step.What, works: Bool) {
    let catching = Catching(defaults: withNote(sites)) { nil }
    catching.cameToTheFront(at: after(1))
    #expect(catching.steps.map(\.what) == [.turnOnTheExtension, second])
    #expect(catching.canBeSwitched(openingIn: deezer) == works)
    #expect(catching.isOn(openingIn: deezer) == works)
}

@MainActor @Test func withNoSavedMusicAppTheSwitchIsOffAndCantBeUsed() {
    let catching = Catching(defaults: withNote("every")) { nil }
    catching.cameToTheFront(at: after(1))
    #expect(!catching.canBeSwitched(openingIn: nil))
    #expect(!catching.isOn(openingIn: nil))
}

@MainActor @Test func switchedOffItStaysOffWhenTheBoppinAppStartsAgainWithNoStepLeftToDo() {
    let defaults = withNote("every")
    Catching(defaults: defaults) { nil }.turn(on: false)

    let startedAgain = Catching(defaults: defaults) { nil }
    startedAgain.cameToTheFront(at: after(1))
    #expect(!startedAgain.isOn(openingIn: deezer))
    #expect(startedAgain.canBeSwitched(openingIn: deezer))
    #expect(startedAgain.done == [true, true])

    startedAgain.turn(on: true)
    #expect(startedAgain.isOn(openingIn: deezer))
}

@MainActor @Test func switchedOffOrWithNoSavedMusicAppTheExtensionIsToldToLeaveEveryPageAlone() async {
    let defaults = freshDefaults()
    let page = CaughtPage(["address": "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC", "openedAt": 0.0])
    #expect(await Catching.reply(to: nil, for: { deezer }, in: defaults)["catches"] as? Bool == true)
    #expect(await Catching.reply(to: nil, for: { nil }, in: defaults)["catches"] as? Bool == false)

    let catching = Catching(defaults: defaults) { nil }
    catching.turn(on: false)
    let answer = await Catching.reply(to: page, for: { deezer }, in: defaults)
    #expect(answer["catches"] as? Bool == false)
    #expect(answer["goTo"] as? String == "")

    catching.turn(on: true)
    #expect(await Catching.reply(to: nil, for: { deezer }, in: defaults)["catches"] as? Bool == true)
}

@MainActor @Test func aSongFoundOnlyAfterItWasSwitchedOffDoesntTellTheExtensionItIsOnAgain() async {
    let defaults = freshDefaults()
    let page = CaughtPage(["address": "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC", "openedAt": 0.0])
    let answer = await Catching.reply(
        to: page, for: { deezer }, in: defaults,
        asking: { _, _ in
            Catching(defaults: defaults) { nil }.turn(on: false)
            return ["goTo": "https://www.deezer.com/track/14408104"]
        })
    #expect(answer["catches"] as? Bool == false)
}

@MainActor @Test(arguments: [["address": "https://www.deezer.com/track/908604612"], ["sites": "most"], [:]])
func aMessageThatIsNoNoteLeavesTheEarlierOne(message: [String: String]) {
    let defaults = withNote("every")
    Catching.keepNote(message, in: defaults, at: after(1))
    let catching = Catching(defaults: defaults) { nil }
    catching.cameToTheFront(at: after(2))
    #expect(catching.done == [true, true])
}

@MainActor @Test(arguments: [(false, true, [true, true]), (true, false, [false, false])])
func whatWasKeptBeforeTheClockWasSetBackGivesWayToWhatIsNew(said: Bool, says: Bool, done: [Bool]) async {
    let defaults = freshDefaults()
    Catching.keepNote(["sites": "every"], in: defaults, at: after(1_000_000))
    let ahead = Catching(defaults: defaults) { said }
    ahead.cameToTheFront(at: after(1_000_001))
    #expect(await eventually { ahead.done == (said ? [true, true] : [false, false]) })

    let catching = Catching(defaults: defaults) { says }
    catching.cameToTheFront(at: after(1))
    #expect(await eventually { catching.done == done })
}
