import Foundation
import Testing

@testable import BoppinKit

private struct SendingOnCase: Decodable {
    struct Event: Decodable {
        let atS: Double
        let comes: String
    }

    let way: String
    let savedMusicApp: String?
    let handedIn: String
    let events: [Event]
    let asksTheWorker: Bool
    let then: String
    let atS: Double

    var says: String {
        let events = events.map { ", \($0.comes) at \($0.atS) s" }.joined()
        return "\(savedMusicApp ?? "none") saved, \(handedIn)\(events)"
    }
}

private let realLink = "https://www.deezer.com/track/14408104"

@MainActor private final class Sent {
    let time = PageTime()
    let worker = WorkerAnswers()
    let socket = OpenSocket()
    let model: SendingOn
    private(set) var ends: [SendingOn.End] = []

    init(savedMusicApp: String? = "deezer", way: SendingOn.Way = .shared) {
        let time = time
        let worker = worker
        var ended: @MainActor (SendingOn.End) -> Void = { _ in }
        model = SendingOn(
            savedMusicApp: savedMusicApp.map { MusicApp(id: $0, name: $0.capitalized) },
            way: way,
            api: BoppinAPI(base: BuildSettings.boppinDe) { try await worker.transport($0) },
            socket: socket.open,
            clock: { time.clock() },
            sleep: time.sleep,
            ended: { ended($0) }
        )
        ended = { [weak self] in self?.ends.append($0) }
    }

    func isAsked(_ number: Int) async -> Bool {
        let start = Duration.seconds(time.seconds)
        return await eventually {
            self.worker.count == number && self.time.waiting.contains(start + IntoTheWait.takingAWhile)
                && self.time.waiting.contains(start + IntoTheWait.givesUp)
        }
    }
}

@MainActor @Test(.timeLimit(.minutes(1))) func aSharedSongLinkIsSentOnAsTheRuleCasesSay() async throws {
    try await followTheRuleCases("shared", .shared, atLeast: 30)
}

@MainActor @Test(.timeLimit(.minutes(1))) func aCaughtSongLinkIsSentOnOrLeftAsTheRuleCasesSay() async throws {
    try await followTheRuleCases("caught", .caught, atLeast: 20)
}

@MainActor private func followTheRuleCases(_ named: String, _ way: SendingOn.Way, atLeast count: Int) async throws {
    let cases: [SendingOnCase] = try Answers.ruleCases("bop/cases/sending-a-song-link-on.json")
    let followed = cases.filter { $0.way == named }
    #expect(followed.count >= count)
    for rule in followed {
        let sent = Sent(savedMusicApp: rule.savedMusicApp, way: way)
        defer { sent.worker.answerAll() }
        sent.model.send(rule.handedIn)
        if rule.asksTheWorker { #expect(await sent.isAsked(1), "\(rule.says): asked for no bop") }

        for event in rule.events {
            await pass(to: event.atS, sent)
            if event.atS == rule.atS, event.atS < Look.Rules.giveUp {
                #expect(!holds(sent, rule), "\(rule.says): \(rule.then) before \(rule.atS) s")
            }
            try await makeCome(event.comes, sent)
        }
        if rule.atS > sent.time.seconds {
            await pass(to: rule.atS - 0.01, sent)
            #expect(sent.model.state == .waiting, "\(rule.says): over before \(rule.atS) s")
            await pass(to: rule.atS, sent)
        }
        #expect(await eventually { holds(sent, rule) }, "\(rule.says): \(sent.model.state), not \(rule.then)")
        #expect((sent.worker.count > 0) == rule.asksTheWorker, "\(rule.says)")
    }
}

@MainActor private func holds(_ sent: Sent, _ rule: SendingOnCase) -> Bool {
    switch rule.then {
    case "open the bop's link": sent.ends == [.opensTheBopsLink(URL(string: realLink)!)]
    case "open the link as it is":
        sent.ends == [.opensTheLinkAsItIs(URL(string: rule.handedIn.replacing("Listen: ", with: ""))!)]
    case "show the bop page": sent.ends == [.showsTheBopPage(id: "Ab3dE9xZ")]
    case "pick a music app": sent.ends == [.picksAMusicApp]
    case "end without a word": sent.ends == [.nothing]
    case "step aside": sent.ends == [.stepsAside]
    case "nothing": sent.ends.isEmpty && sent.model.state == .ended(.nothing)
    case "say why": sent.ends.isEmpty && sent.model.words() != nil && !sent.model.canTryAgain
    case "say why, with Try again": sent.ends.isEmpty && sent.model.words() != nil && sent.model.canTryAgain
    case "show Try again alone":
        sent.ends.isEmpty && sent.model.refusal != nil && sent.model.words() == nil && sent.model.canTryAgain
    default: false
    }
}

@MainActor private func pass(to seconds: Double, _ sent: Sent) async {
    for due in [Look.Rules.takingAWhile, Look.Rules.giveUp] where due > sent.time.seconds && due < seconds {
        sent.time.pass(to: due)
        try? await settled()
    }
    sent.time.pass(to: seconds)
    try? await settled()
}

@MainActor private func makeCome(_ event: String, _ sent: Sent) async throws {
    let number = sent.worker.count
    switch event {
    case "the bop with a real link":
        sent.worker.answer(number, with: try WorkerAnswers.saved("bop/answers/saved/v1/bops/new-song.json"))
    case "the bop with a Search link, its look running":
        sent.worker.answer(number, with: WorkerAnswers.answered(try bopRead(where: "deezer", shows: "search link")))
        #expect(await eventually { sent.socket.opened == 1 }, "never listened for Live links")
    case "the bop with a Search link, no look running":
        sent.worker.answer(
            number, with: WorkerAnswers.answered(try bopRead(where: "deezer", shows: "search link", looking: false)))
    case "a real link": try sent.socket.send(["type": "link", "links": [["id": "deezer", "url": realLink]]])
    case "a real link for another music app":
        try sent.socket.send(["type": "link", "links": [["id": "spotify", "url": "https://open.spotify.com/track/1"]]])
    case "the look's done": try sent.socket.send(["type": "done"])
    case "a refusal":
        sent.worker.answer(number, with: try WorkerAnswers.saved("paste/answers/saved/v1/bops/not-a-song.json"))
    case "a refusal that can be tried again":
        sent.worker.answer(number, with: try WorkerAnswers.saved("paste/answers/saved/v1/bops/look-failed.json"))
    case "no answer": sent.worker.answer(number, with: WorkerAnswers.offline)
    case "Try again":
        #expect(await eventually { sent.model.canTryAgain }, "no Try again to tap")
        sent.model.tryAgain()
        #expect(await sent.isAsked(number + 1), "Try again asked for no bop")
    case "Close, Back or Home": sent.model.stop()
    default: Issue.record("no way to make \(event) come")
    }
    try await settled()
}

private let spotifyLink = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"

@MainActor @Test func closeStopsTheWaitAndWhateverComesAfterItIsDropped() async throws {
    let sent = Sent()
    sent.model.send(spotifyLink)
    #expect(await sent.isAsked(1))
    sent.model.stop()
    #expect(sent.model.state == .ended(.nothing))
    #expect(await eventually { !sent.time.waitedFor }, "a clock of the wait still runs")

    try await makeCome("the bop with a real link", sent)
    await pass(to: Look.Rules.giveUp, sent)
    #expect(sent.model.state == .ended(.nothing))
    #expect(sent.ends.isEmpty)
    #expect(sent.model.told == [.openingIn("Deezer")])
}

@MainActor @Test func closeWhileTheLookRunsHangsUpItsLiveLinks() async throws {
    let sent = Sent()
    sent.model.send(spotifyLink)
    #expect(await sent.isAsked(1))
    try await makeCome("the bop with a Search link, its look running", sent)
    sent.model.stop()
    #expect(await eventually { !sent.time.waitedFor }, "still listening")
    try await makeCome("a real link", sent)
    #expect(sent.ends.isEmpty)
}

@MainActor @Test func aLinkReadOnlyAfterCloseIsNotSentOn() async throws {
    for musicApp in ["deezer", nil] {
        let sent = Sent(savedMusicApp: musicApp)
        sent.model.stop()
        sent.model.send(spotifyLink)
        try await settled()
        #expect(sent.model.state == .ended(.nothing))
        #expect(sent.ends.isEmpty)
        #expect(sent.worker.count == 0)
    }
}

/// The card still shows what it says while it slides out.
@MainActor @Test func closeOnARefusalKeepsItAndLeavesNothingToTryAgain() async throws {
    let sent = Sent()
    sent.model.send(spotifyLink)
    #expect(await sent.isAsked(1))
    try await makeCome("no answer", sent)
    #expect(await eventually { sent.model.canTryAgain })
    sent.model.stop()
    sent.model.tryAgain()
    try await settled()
    #expect(sent.model.refusal != nil)
    #expect(sent.worker.count == 1)
}

@MainActor @Test func tryAgainStartsANew10sAndDropsTheLateBopOfTheTryBefore() async throws {
    let sent = Sent()
    sent.model.send(spotifyLink)
    #expect(await sent.isAsked(1))
    await pass(to: Look.Rules.giveUp, sent)
    #expect(await eventually { sent.model.canTryAgain })

    await pass(to: 12, sent)
    sent.model.tryAgain()
    #expect(sent.model.state == .waiting)
    #expect(await sent.isAsked(2))
    sent.worker.answer(1, with: WorkerAnswers.answered(try bopRead(where: "deezer", shows: "search link")))
    try await settled()
    #expect(sent.model.state == .waiting)
    #expect(sent.socket.opened == 0)

    await pass(to: 21.9, sent)
    #expect(sent.model.state == .waiting)
    await pass(to: 22, sent)
    #expect(await eventually { sent.model.canTryAgain }, "the first try's bop counted for the second")
    #expect(sent.ends.isEmpty)
}

@MainActor @Test func aRefusalThatTryingAgainCantHelpIsNotTriedAgain() async throws {
    let sent = Sent()
    sent.model.send(spotifyLink)
    #expect(await sent.isAsked(1))
    try await makeCome("a refusal", sent)
    #expect(await eventually { sent.model.refusal != nil })
    sent.model.tryAgain()
    try await settled()
    #expect(sent.worker.count == 1)
    #expect(sent.model.refusal != nil)
}

@MainActor @Test func aScreenReaderHearsWhereTheSongOpensThenThatItTakesAWhileThenHowItEnded() async throws {
    let sent = Sent()
    sent.model.send(spotifyLink)
    #expect(sent.model.told == [.openingIn("Deezer")])
    #expect(await sent.isAsked(1))
    try await makeCome("the bop with a Search link, its look running", sent)
    await pass(to: Look.Rules.takingAWhile, sent)
    #expect(await eventually { sent.model.told == [.openingIn("Deezer"), .takingAWhile] })
    await pass(to: Look.Rules.giveUp, sent)
    #expect(await eventually { sent.model.state == .ended(.showsTheBopPage(id: "Ab3dE9xZ")) })
    #expect(sent.model.told == [.openingIn("Deezer"), .takingAWhile])
}

@MainActor
@Test(arguments: [
    (
        "en_US", "Opening in Deezer", "boppin converts single songs for now, not albums, playlists or artists."
    ),
    (
        "de_DE", "Wird in Deezer geöffnet",
        "boppin wandelt bisher nur einzelne Songs um, keine Alben, Playlists oder Künstler."
    ),
])
func whatIsToldAndTheReasonOnTheCardAreInTheDevicesLanguage(locale: String, start: String, reason: String) async throws
{
    let locale = Locale(identifier: locale)
    let sent = Sent()
    sent.model.send(spotifyLink)
    #expect(await sent.isAsked(1))
    try await makeCome("a refusal", sent)
    #expect(await eventually { sent.model.told.count == 2 })
    #expect(sent.model.told.map { Texts.spoken($0, locale: locale) } == [start, reason])
    #expect(sent.model.words(locale: locale) == reason)
}

@MainActor @Test func textLongerThanTheLongestPasteEndsWithoutAWordAndIsNeverSent() async throws {
    let cases = try longestPasteCases(via: "share")
    #expect(cases.count >= 4)
    for rule in cases {
        let sent = Sent()
        defer { sent.worker.answerAll() }
        sent.model.send(rule.padded)
        let taken = rule.then == "a wait"
        if taken { #expect(await sent.isAsked(1)) }
        #expect(sent.worker.count == (taken ? 1 : 0), "\(rule.padded.utf16.count) code units")
        #expect(sent.ends == (taken ? [] : [.nothing]), "\(rule.padded.utf16.count) code units")
    }
}

@Test func eachEndOpensItsOwnAddress() {
    let deezer = URL(string: realLink)!
    let boppin = BuildSettings(info: [:])
    #expect(SendingOn.End.opensTheLinkAsItIs(deezer).address(in: boppin) == deezer)
    #expect(SendingOn.End.opensTheBopsLink(deezer).address(in: boppin) == deezer)
    #expect(
        SendingOn.End.showsTheBopPage(id: "Ab3dE9xZ").address(in: boppin) == ReceiverAddress.bopPage(id: "Ab3dE9xZ").url
    )
    #expect(SendingOn.End.picksAMusicApp.address(in: boppin) == ReceiverAddress.musicAppPicker.url)
    #expect(SendingOn.End.nothing.address(in: boppin) == nil)
    #expect(SendingOn.End.stepsAside.address(in: boppin) == nil)
}

@Test func aScreensRunOpensTheStandInInAMusicAppsPlaceAndReadsItsAddressBackAsTheMusicAppsLink() {
    let screens = BuildSettings(info: ["BoppinAPIBase": "http://localhost:8787", "BoppinScreensRun": "YES"])
    let standIn = screens.musicAppLink(URL(string: realLink)!)
    #expect(SendingOn.End.opensTheBopsLink(URL(string: realLink)!).address(in: screens) == standIn)
    #expect(screens.asShared(standIn.absoluteString) == realLink)
    #expect(screens.asShared("Listen: \(standIn.absoluteString)") == "Listen: \(standIn.absoluteString)")
    #expect(screens.asShared(spotifyLink) == spotifyLink)
    #expect(BuildSettings(info: [:]).asShared(standIn.absoluteString) == standIn.absoluteString)
}
