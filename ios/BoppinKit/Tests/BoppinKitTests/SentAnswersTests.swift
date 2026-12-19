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

private func type(of file: [String: Any]) throws -> (any Decodable.Type)? {
    let request = try #require(file["request"] as? String)
    let address = request.drop { $0 != " " }.dropFirst()
    if let message = file["message"] as? [String: Any] {
        return message["links"] == nil ? SentLiveLinksDone.self : SentLiveLinksMessage.self
    }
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
