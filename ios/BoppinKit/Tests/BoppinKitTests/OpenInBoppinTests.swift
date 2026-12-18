import BoppinKit
import Foundation
import Synchronization
import Testing

private let rickAstley =
    "Never Gonna Give You Up by Rick Astley\nhttps://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc"

/// Stands for the open call: keeps each address it was asked to open and the way to answer it, and reaches iOS's
/// `open` or not as `reached` says.
@MainActor private final class OpenCall {
    private(set) var addresses: [URL] = []
    private var answers: [@Sendable (Bool) -> Void] = []
    let reached: OpenInBoppin.Reached

    init(reached: OpenInBoppin.Reached = .asked) {
        self.reached = reached
    }

    var open: OpenInBoppin.Open {
        { address, answered in
            self.addresses.append(address)
            self.answers.append(answered)
            return self.reached
        }
    }

    /// iOS's answer to the last call: whether it took the address.
    func answer(_ opened: Bool) {
        answers.last?(opened)
    }
}

private final class Seen: Sendable {
    private let states = Mutex<[OpenInBoppin.State]>([])
    func add(_ state: OpenInBoppin.State) { states.withLock { $0.append(state) } }
    var all: [OpenInBoppin.State] { states.withLock { $0 } }
}

@MainActor private func opening(on moments: Moments = Moments(), seen: Seen = Seen()) -> OpenInBoppin {
    OpenInBoppin(sleep: moments.sleep) { seen.add($0) }
}

@Test @MainActor func theBoppinAppIsAskedToOpenWhatWasSharedAsAPasteAddressAndNothingShowsMeanwhile() throws {
    let call = OpenCall()
    let action = opening()

    action.open(rickAstley, with: call.open)

    #expect(call.addresses == [try #require(PasteAddress(text: rickAstley)).url])
    #expect(action.state == .opening)
}

@Test @MainActor func aYesEndsTheAction() async {
    let call = OpenCall()
    let seen = Seen()
    let action = opening(seen: seen)
    action.open(rickAstley, with: call.open)

    call.answer(true)

    #expect(await eventually { action.state == .opened })
    #expect(seen.all == [.opened])
}

@Test @MainActor func aNoSaysSomethingWentWrong() async {
    let call = OpenCall()
    let seen = Seen()
    let action = opening(seen: seen)
    action.open(rickAstley, with: call.open)

    call.answer(false)

    #expect(await eventually { action.state == .didNotOpen })
    #expect(seen.all == [.didNotOpen])
}

@Test(arguments: [OpenInBoppin.Reached.noApplication, .noCall])
@MainActor func noApplicationUpTheChainOrNoSuchCallOnItSaysSomethingWentWrongAtOnce(reached: OpenInBoppin.Reached) {
    let call = OpenCall(reached: reached)
    let seen = Seen()
    let action = opening(seen: seen)

    action.open(rickAstley, with: call.open)

    #expect(action.state == .didNotOpen)
    #expect(seen.all == [.didNotOpen])
}

@Test @MainActor func fiveSecondsOfSilenceSaySomethingWentWrong() async {
    let moments = Moments()
    let action = opening(on: moments)
    action.open(rickAstley, with: OpenCall().open)
    #expect(await eventually { moments.waiting == [OpenInBoppin.givesUpAfter] })
    #expect(OpenInBoppin.givesUpAfter == .seconds(5))

    moments.pass(to: .milliseconds(4999))
    try? await Task.sleep(for: .milliseconds(20))
    #expect(action.state == .opening)

    moments.pass(to: .seconds(5))
    #expect(await eventually { action.state == .didNotOpen })
}

@Test @MainActor func aYesAfterSomethingWentWrongEndsTheActionToo() async {
    let moments = Moments()
    let call = OpenCall()
    let seen = Seen()
    let action = opening(on: moments, seen: seen)
    action.open(rickAstley, with: call.open)
    #expect(await eventually { !moments.waiting.isEmpty })
    moments.pass(to: .seconds(5))
    #expect(await eventually { action.state == .didNotOpen })

    call.answer(true)

    #expect(await eventually { action.state == .opened })
    #expect(seen.all == [.didNotOpen, .opened])
}

@Test @MainActor func aYesInTimeIsNotUndoneWhenTheFiveSecondsPass() async {
    let moments = Moments()
    let call = OpenCall()
    let seen = Seen()
    let action = opening(on: moments, seen: seen)
    action.open(rickAstley, with: call.open)
    #expect(await eventually { !moments.waiting.isEmpty })
    call.answer(true)
    #expect(await eventually { action.state == .opened })

    moments.pass(to: .seconds(5))
    try? await Task.sleep(for: .milliseconds(20))

    #expect(action.state == .opened)
    #expect(seen.all == [.opened])
}

@Test @MainActor func aNoAfterGivingUpChangesNothing() async {
    let moments = Moments()
    let call = OpenCall()
    let seen = Seen()
    let action = opening(on: moments, seen: seen)
    action.open(rickAstley, with: call.open)
    #expect(await eventually { !moments.waiting.isEmpty })
    moments.pass(to: .seconds(5))
    #expect(await eventually { action.state == .didNotOpen })

    call.answer(false)
    try? await Task.sleep(for: .milliseconds(20))

    #expect(seen.all == [.didNotOpen])
}

@Test @MainActor func openInBoppinFollowsTheLongestPastesShareCases() throws {
    let cases = try longestPasteCases(via: "share")
    #expect(cases.count >= 4)
    for rule in cases {
        let call = OpenCall()
        let seen = Seen()
        let action = opening(seen: seen)
        let taken = rule.then == "a wait"
        let state: OpenInBoppin.State = taken ? .opening : .notTaken
        let changes: [OpenInBoppin.State] = taken ? [] : [.notTaken]

        action.open(rule.padded, with: call.open)

        let said = "\(rule.padded.utf16.count) code units: \(rule.then)"
        #expect(call.addresses.count == (taken ? 1 : 0), "\(said)")
        #expect(action.state == state, "\(said)")
        #expect(seen.all == changes, "\(said)")
    }
}

@Test @MainActor func iOSIsAskedOnceThoughOpenIsCalledAgain() {
    let call = OpenCall()
    let action = opening()

    action.open(rickAstley, with: call.open)
    action.open(rickAstley, with: call.open)

    #expect(call.addresses.count == 1)
}

@Test(arguments: [("en_US", "Something went wrong"), ("de_DE", "Etwas ist schiefgelaufen")])
func somethingWentWrongIsInTheDevicesLanguage(locale: String, expected: String) {
    var text = Texts.failedTitle
    text.locale = Locale(identifier: locale)
    #expect(String(localized: text) == expected)
}
