import Foundation
import Testing

@testable import BoppinKit

private let spotifyLink = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
private let openedAt = Date(timeIntervalSince1970: 1_800_000_000)

@MainActor private final class Caught {
    let time = PageTime()
    let worker = WorkerAnswers()
    let socket = OpenSocket()
    private(set) var answer: [String: String]?

    /// `secondsLate`: how long Safari took to start the native part.
    init(
        _ address: String = spotifyLink, savedMusicApp: String? = "deezer", secondsLate: Double = 0,
        info: [String: Any] = [:]
    ) throws {
        let message: [String: Any] = ["address": address, "openedAt": openedAt.timeIntervalSince1970 * 1000]
        let page = try #require(CaughtPage(message))
        let (time, worker, socket) = (time, worker, socket)
        let settings = BuildSettings(info: info)
        Task {
            answer = await page.answer(
                for: savedMusicApp.map { MusicApp(id: $0, name: $0.capitalized) },
                settings: settings,
                api: BoppinAPI(base: settings.apiBase) { try await worker.transport($0) },
                socket: socket.open,
                now: openedAt.addingTimeInterval(secondsLate),
                clock: { time.clock() },
                sleep: time.sleep
            )
        }
    }

    func isAsked() async -> Bool {
        await eventually { self.worker.count == 1 && self.time.waiting.count >= 2 }
    }

    func answers(_ goTo: String) async -> Bool {
        await eventually { self.answer == ["goTo": goTo] }
    }
}

@MainActor @Test func aCaughtPageGoesOnToTheBopsLink() async throws {
    let caught = try Caught()
    #expect(await caught.isAsked())
    caught.worker.answer(1, with: try WorkerAnswers.saved("bop/answers/saved/v1/bops/new-song.json"))
    #expect(await caught.answers("https://www.deezer.com/track/14408104"))
}

@MainActor @Test func aCaughtPageWithOnlyASearchLinkGoesOnToTheShortLinkThatNeverAutoOpens() async throws {
    let caught = try Caught()
    #expect(await caught.isAsked())
    caught.worker.answer(
        1, with: WorkerAnswers.answered(try bopRead(where: "deezer", shows: "search link", looking: false)))
    #expect(await caught.answers("https://boppin.de/s/Ab3dE9xZ?waited=1"))
    let link = ClaimedLink(try #require(URL(string: caught.answer?["goTo"] ?? "")))
    #expect(link == ClaimedLink(neverAutoOpening: "Ab3dE9xZ"))
}

@MainActor @Test func aCaughtPageBoppinCanDoNothingForStaysAsItIs() async throws {
    #expect(try await Caught(savedMusicApp: nil).answers(""))
    #expect(try await Caught("https://www.deezer.com/track/908604612").answers(""))
    let refused = try Caught()
    #expect(await refused.isAsked())
    refused.worker.answer(1, with: try WorkerAnswers.saved("paste/answers/saved/v1/bops/not-a-song.json"))
    #expect(await refused.answers(""))
}

/// The content script drops an answer after its 10 s, which began before Safari started the native part.
@MainActor @Test func theBopPagesAnswerReachesTheContentScriptBeforeItsOwn10sAreOver() async throws {
    let caught = try Caught(secondsLate: 4)
    #expect(await caught.isAsked())
    caught.worker.answer(1, with: WorkerAnswers.answered(try bopRead(where: "deezer", shows: "search link")))
    #expect(await eventually { caught.socket.opened == 1 })
    caught.time.pass(to: 5.4)
    try await settled()
    #expect(caught.answer == nil)
    caught.time.pass(to: 5.5)
    #expect(await caught.answers("https://boppin.de/s/Ab3dE9xZ?waited=1"))
}

@MainActor @Test func aScreensRunCatchesTheStandInsSongPageAndOpensMapsInAMusicAppsPlace() async throws {
    let info = ["BoppinAPIBase": "http://localhost:8787", "BoppinScreensRun": "YES"]
    let page = "http://localhost:8787/song-page?to="
    #expect(try await Caught(page + "https://www.deezer.com/track/908604612", info: info).answers(""))
    let caught = try Caught(page + spotifyLink, info: info)
    #expect(await caught.isAsked())
    caught.worker.answer(1, with: try WorkerAnswers.saved("bop/answers/saved/v1/bops/new-song.json"))
    #expect(await caught.answers("https://maps.apple.com/?q=https://www.deezer.com/track/14408104"))
}

@Test func aMessageThatTellsOfNoPageIsNone() {
    #expect(CaughtPage(nil) == nil)
    #expect(CaughtPage(["address": spotifyLink]) == nil)
    #expect(CaughtPage(["openedAt": 0.0]) == nil)
}

@Test func aLinkPickedInBoppinIsMarkedAsTheSafariExtensionReadsIt() throws {
    let marked = CaughtPage.leftAlone(URL(string: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=a")!)
    #expect(marked.absoluteString == "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=a#boppin")
    let cover = Answers.libs.deletingLastPathComponent().appending(path: "ios/SafariExtension/cover.js")
    #expect(try String(contentsOf: cover, encoding: .utf8).contains(##"PICKED_IN_BOPPIN = "#boppin""##))
}
