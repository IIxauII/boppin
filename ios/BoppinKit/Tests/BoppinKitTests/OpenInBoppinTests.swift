import BoppinKit
import Foundation
import Synchronization
import Testing

private let rickAstley =
    "Never Gonna Give You Up by Rick Astley\nhttps://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc"

@MainActor private final class IOS {
    private(set) var addresses: [URL] = []
    private var answers: [@Sendable (Bool) -> Void] = []
    let reached: OpenCall.Reached

    init(reached: OpenCall.Reached = .asked) {
        self.reached = reached
    }

    var open: OpenCall.Open {
        { address, answered in
            self.addresses.append(address)
            self.answers.append(answered)
            return self.reached
        }
    }

    func answer(_ opened: Bool) {
        answers.last?(opened)
    }
}

private final class Seen: Sendable {
    private let states = Mutex<[OpenCall.State]>([])
    func add(_ state: OpenCall.State) { states.withLock { $0.append(state) } }
    var all: [OpenCall.State] { states.withLock { $0 } }
}

@MainActor private func opening(on moments: Moments = Moments(), seen: Seen = Seen()) -> OpenCall {
    OpenCall(sleep: moments.sleep) { seen.add($0) }
}

@Test @MainActor func theBoppinAppIsAskedToOpenWhatWasSharedAsAPasteAddressAndNothingShowsMeanwhile() throws {
    let call = IOS()
    let action = opening()

    action.open(PasteAddress(text: rickAstley)?.url, with: call.open)

    #expect(call.addresses == [try #require(PasteAddress(text: rickAstley)).url])
    #expect(action.state == .opening)
}

@Test @MainActor func aYesEndsTheAction() async {
    let call = IOS()
    let seen = Seen()
    let action = opening(seen: seen)
    action.open(PasteAddress(text: rickAstley)?.url, with: call.open)

    call.answer(true)

    #expect(await eventually { action.state == .opened })
    #expect(seen.all == [.opened])
}

@Test @MainActor func aNoSaysSomethingWentWrong() async {
    let call = IOS()
    let seen = Seen()
    let action = opening(seen: seen)
    action.open(PasteAddress(text: rickAstley)?.url, with: call.open)

    call.answer(false)

    #expect(await eventually { action.state == .didNotOpen })
    #expect(seen.all == [.didNotOpen])
}

@Test(arguments: [OpenCall.Reached.noApplication, .noCall])
@MainActor func noApplicationUpTheChainOrNoSuchCallOnItSaysSomethingWentWrongAtOnce(reached: OpenCall.Reached) {
    let call = IOS(reached: reached)
    let seen = Seen()
    let action = opening(seen: seen)

    action.open(PasteAddress(text: rickAstley)?.url, with: call.open)

    #expect(action.state == .didNotOpen)
    #expect(seen.all == [.didNotOpen])
}

@Test @MainActor func fiveSecondsOfSilenceSaySomethingWentWrong() async {
    let moments = Moments()
    let action = opening(on: moments)
    action.open(PasteAddress(text: rickAstley)?.url, with: IOS().open)
    #expect(await eventually { moments.waiting == [OpenCall.givesUpAfter] })
    #expect(OpenCall.givesUpAfter == .seconds(5))

    moments.pass(to: .milliseconds(4999))
    try? await Task.sleep(for: .milliseconds(20))
    #expect(action.state == .opening)

    moments.pass(to: .seconds(5))
    #expect(await eventually { action.state == .didNotOpen })
}

@Test @MainActor func aYesAfterSomethingWentWrongEndsTheActionToo() async {
    let moments = Moments()
    let call = IOS()
    let seen = Seen()
    let action = opening(on: moments, seen: seen)
    action.open(PasteAddress(text: rickAstley)?.url, with: call.open)
    #expect(await eventually { !moments.waiting.isEmpty })
    moments.pass(to: .seconds(5))
    #expect(await eventually { action.state == .didNotOpen })

    call.answer(true)

    #expect(await eventually { action.state == .opened })
    #expect(seen.all == [.didNotOpen, .opened])
}

@Test @MainActor func aYesInTimeIsNotUndoneWhenTheFiveSecondsPass() async {
    let moments = Moments()
    let call = IOS()
    let seen = Seen()
    let action = opening(on: moments, seen: seen)
    action.open(PasteAddress(text: rickAstley)?.url, with: call.open)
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
    let call = IOS()
    let seen = Seen()
    let action = opening(on: moments, seen: seen)
    action.open(PasteAddress(text: rickAstley)?.url, with: call.open)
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
        let call = IOS()
        let seen = Seen()
        let action = opening(seen: seen)
        let taken = rule.then == "a wait"
        let state: OpenCall.State = taken ? .opening : .nothingToOpen
        let changes: [OpenCall.State] = taken ? [] : [.nothingToOpen]

        action.open(PasteAddress(text: rule.padded)?.url, with: call.open)

        let said = "\(rule.padded.utf16.count) code units: \(rule.then)"
        #expect(call.addresses.count == (taken ? 1 : 0), "\(said)")
        #expect(action.state == state, "\(said)")
        #expect(seen.all == changes, "\(said)")
    }
}

@Test @MainActor func iOSIsAskedOnceThoughOpenIsCalledAgain() {
    let call = IOS()
    let action = opening()

    action.open(PasteAddress(text: rickAstley)?.url, with: call.open)
    action.open(PasteAddress(text: rickAstley)?.url, with: call.open)

    #expect(call.addresses.count == 1)
}

@Test(arguments: [("en_US", "Something went wrong"), ("de_DE", "Etwas ist schiefgelaufen")])
func somethingWentWrongIsInTheDevicesLanguage(locale: String, expected: String) {
    var text = Texts.failedTitle
    text.locale = Locale(identifier: locale)
    #expect(String(localized: text) == expected)
}
