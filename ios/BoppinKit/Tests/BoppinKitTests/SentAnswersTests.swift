import Foundation
import Testing

@testable import BoppinKit

private func everyAnswer() throws -> [String] {
    try FileManager.default.contentsOfDirectory(atPath: Answers.libs.path).flatMap { subject in
        let folder = "\(subject)/answers"
        let paths = FileManager.default.enumerator(atPath: Answers.libs.appending(path: folder).path)
        return (paths?.allObjects as? [String] ?? []).filter { $0.hasSuffix(".json") }.map { "\(folder)/\($0)" }
    }.sorted()
}

private func json(_ object: Any) throws -> Data {
    try JSONSerialization.data(withJSONObject: object)
}

private func body(_ path: String) throws -> [String: Any] {
    try #require(try Answers.object(at: path)["body"] as? [String: Any])
}

private func read<Answer: Decodable>(_ body: [String: Any], as _: Answer.Type) throws -> Answer {
    try JSONDecoder().decode(Answer.self, from: json(body))
}

private func type(of file: [String: Any]) throws -> (any Decodable.Type)? {
    let request = try #require(file["request"] as? String)
    let address = request.drop { $0 != " " }.dropFirst()
    if file["message"] != nil { return SentLiveLinksMessage.self }
    if file["body"] == nil || address == "/api/v1/paste" { return nil }
    if try #require(file["status"] as? Int) >= 400 { return SentRefusalAnswer.self }
    if address == "/api/v1/music-apps" { return SentMusicAppsAnswer.self }
    if address == "/api/v1/suggestions" { return SentSuggestionsAnswer.self }
    try #require(address.hasPrefix("/api/v1/bops"), "no type for what \(address) answers")
    return SentBopAnswer.self
}

@Test func everyAnswerIsReadButTheWebsitesOwnAndNoAnswer() throws {
    var unread: [String] = []
    for path in try everyAnswer() {
        let file = try Answers.object(at: path)
        guard let type = try type(of: file) else {
            unread.append(path)
            continue
        }
        let answer = try #require(file["message"] ?? file["body"])
        #expect(throws: Never.self, "\(path)") { try JSONDecoder().decode(type, from: json(answer)) }
    }
    #expect(
        unread == [
            "bop/answers/by-hand/v1/bops/read/no-answer.json",
            "paste/answers/saved/v1/paste/music-app-not-answering.json",
            "paste/answers/saved/v1/paste/unknown-site.json",
        ])
}

@Test func aSentAnswersUnknownFieldIsPassedBy() throws {
    let answer = try read(body("bop/answers/by-hand/v1/bops/unknown-field.json"), as: SentBopAnswer.self)
    #expect(answer.bop.title == "Never Gonna Give You Up")
    #expect(answer.bop.musicApps.map(\.id) == ["spotify", "deezer"])
}

@Test func aSentAnswersMissingAlbumOrCoverIsNone() throws {
    var bopAnswer = try body("bop/answers/saved/v1/bops/new-song.json")
    var bop = try #require(bopAnswer["bop"] as? [String: Any])
    bop["album"] = nil
    bop["cover"] = nil
    bopAnswer["bop"] = bop
    let readBop = try read(bopAnswer, as: SentBopAnswer.self).bop
    #expect(readBop.album == nil)
    #expect(readBop.cover == nil)

    var words = try body("paste/answers/saved/v1/suggestions/words.json")
    let songs = try #require(words["songs"] as? [[String: Any]])
    words["songs"] = songs.map { song in song.filter { $0.key != "album" && $0.key != "cover" } }
    let suggestions = try read(words, as: SentSuggestionsAnswer.self).songs
    #expect(!suggestions.isEmpty && suggestions.count == songs.count)
    #expect(suggestions.allSatisfy { $0.album == nil && $0.cover == nil })
}

@Test func aSentAnswersUnknownCodeKindOrMusicAppIsText() throws {
    let refusal = try read(body("paste/answers/by-hand/v1/unknown-code.json"), as: SentRefusalAnswer.self).refusal
    #expect(refusal.code == "aCodeNoAppKnows")

    let musicApps = try read(body("bop/answers/by-hand/v1/bops/unknown-music-app.json"), as: SentBopAnswer.self)
        .bop.musicApps
    #expect(musicApps[1].id == "napster")

    var none = try body("paste/answers/saved/v1/suggestions/none-found.json")
    none["kind"] = "aKindNoAppKnows"
    #expect(try read(none, as: SentSuggestionsAnswer.self).kind == "aKindNoAppKnows")

    let hint = try read(["kind": "aKindNoAppKnows", "musicApps": [String]()], as: SentPasteInstead.self)
    #expect(hint.kind == "aKindNoAppKnows")
}
