import BoppinKit
import Foundation
import Synchronization
import Testing

@Test func theMusicAppsAreListedInTheWorkersOrderForTheCountry() async throws {
    let listed = try await Answers.api(answering: "catalog/answers/saved/v1/music-apps/FR.json").musicApps()
    let musicApps = try listed.get()
    #expect(musicApps.shown == 5)
    #expect(musicApps.musicApps.prefix(3).map(\.id) == ["spotify", "deezer", "youtube"])
    #expect(musicApps.musicApps[2] == MusicApp(id: "youtube", name: "YouTube Music"))
}

@Test func everySavedMusicAppsAnswerIsListed() async throws {
    let files = try Answers.files(in: "catalog/answers/saved/v1/music-apps")
    #expect(files.count >= 2)
    for file in files {
        let listed = try await Answers.api(answering: file).musicApps()
        #expect((try? listed.get())?.musicApps.count == 11, "\(file)")
    }
}

@Test func theMusicAppsAreAskedForWithBoppinsUserAgent() async throws {
    let (_, body) = try Answers.answer("catalog/answers/saved/v1/music-apps/DE.json")
    let api = BoppinAPI(base: BuildSettings.boppinDe) { request in
        #expect(request.httpMethod == "GET")
        #expect(request.url == URL(string: "https://boppin.de/api/v1/music-apps")!)
        #expect(request.value(forHTTPHeaderField: "User-Agent") == "boppin-ios")
        return (body, HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!)
    }
    #expect((try? await api.musicApps().get()) != nil)
}

@Test func noConnectionIsRefusedAsNoConnection() async {
    let api = BoppinAPI(base: BuildSettings.boppinDe) { _ in throw URLError(.notConnectedToInternet) }
    #expect(await api.musicApps() == .failure(.noConnection))
}

@Test func anAnswerThatIsntBoppinsIsRefusedAsAMusicAppNotAnswering() async {
    let page = Data("<html>Just a moment…</html>".utf8)
    #expect(
        await Answers.api(status: 403, body: page, contentType: "text/html").musicApps() == .failure(.notBoppinsAnswer))
}

@Test func anEndedVersionIsRefusedByItsCode() async throws {
    let listed = try await Answers.api(answering: "paste/answers/by-hand/v1/app-too-old.json").musicApps()
    #expect(listed == .failure(Refusal(code: "appTooOld", canRetry: false)))
}

private struct ListReadingCase: Decodable {
    let has: String
    let then: String
    let reads: Reads?

    struct Reads: Decodable {
        let shown: Int
        let musicApps: [Answers.NamedMusicApp]
    }

    var listed: Result<MusicApps, Refusal> {
        guard let reads else { return .failure(Refusal(code: then, canRetry: true)) }
        return .success(
            MusicApps(shown: reads.shown, musicApps: reads.musicApps.map { MusicApp(id: $0.id, name: $0.name) }))
    }
}

@Test func theMusicAppListIsReadWholeOrNotAtAllAsTheRuleCasesSay() async throws {
    let cases: [(api: BoppinAPI, rule: ListReadingCase)] = try Answers.readingCases(
        "catalog/cases/reading-the-music-app-list.json")
    #expect(cases.count >= 14)
    for (api, rule) in cases {
        #expect((rule.then == "the list") == (rule.reads != nil), "\(rule.has)")
        #expect(await api.musicApps() == rule.listed, "\(rule.has)")
    }
}

private struct ListCase: Decodable {
    let then: [Step]
    let shows: String
    let tryAgain: Bool
    let reads: Int

    struct Step: Decodable {
        let comes: String
    }
}

private final class HeldReads: Sendable {
    private let waiting = Mutex<CheckedContinuation<Result<MusicApps, Refusal>, Never>?>(nil)

    var asked: Bool { waiting.withLock { $0 != nil } }

    func read() async -> Result<MusicApps, Refusal> {
        await withCheckedContinuation { continuation in
            waiting.withLock { $0 = continuation }
        }
    }

    func answer(_ answer: Result<MusicApps, Refusal>) {
        waiting.withLock { held in
            held?.resume(returning: answer)
            held = nil
        }
    }
}

@MainActor @Test func settingsReadsTheListOfMusicAppsAsTheRuleCasesSay() async throws {
    let cases: [ListCase] = try Answers.ruleCases("catalog/cases/music-app-list.json")
    #expect(cases.count >= 11)
    let theList = try await Answers.api(answering: "catalog/answers/saved/v1/music-apps/DE.json").musicApps()
    for rule in cases {
        let held = HeldReads()
        let list = MusicAppsList(read: { await held.read() })
        let saved = SavedMusicApp(defaults: freshDefaults())
        saved.listed(try theList.get())
        var reading: [Task<Void, Never>] = []
        for step in rule.then {
            switch step.comes {
            case "opens", "Try again":
                reading.append(Task { await list.load(telling: saved) })
                #expect(await eventually { held.asked })
            case "closes": break
            case "the list", "no answer", "a refusal":
                let answer: Result<MusicApps, Refusal> =
                    switch step.comes {
                    case "the list": theList
                    case "no answer": .failure(.noConnection)
                    default: .failure(Refusal(code: "appTooOld", canRetry: false))
                    }
                held.answer(answer)
                for task in reading { await task.value }
                reading = []
            default: Issue.record("a step no test knows: \(step.comes)")
            }
        }
        let shows =
            switch list.listed {
            case nil: "being read"
            case .success?: "the list"
            case .failure?: list.reason == nil ? "nothing" : "the reason"
            }
        let said = "\(rule.then.map(\.comes))"
        #expect(shows == rule.shows, "\(said)")
        #expect(list.canTryAgain == rule.tryAgain, "\(said)")
        #expect(list.reads == rule.reads, "\(said)")
        held.answer(.failure(.noConnection))
        for task in reading { await task.value }
    }
}
