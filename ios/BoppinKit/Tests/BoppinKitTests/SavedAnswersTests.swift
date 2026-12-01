import Foundation
import Testing
@testable import BoppinKit

@Test func readsASavedAnswerFromTheRepoRoot() throws {
    let root = URL(filePath: #filePath).deletingLastPathComponent().appending(path: "../../../../api-answers").standardized
    let data = try Data(contentsOf: root.appending(path: "saved/bop.json"))
    let answer = try #require(try JSONSerialization.jsonObject(with: data) as? [String: Any])
    let bop = try #require(answer["bop"] as? [String: Any])
    #expect(bop["shortLink"] as? String == ShortLink(id: "abc").url.absoluteString)
}
