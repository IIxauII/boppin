import BoppinKit
import Foundation

enum Answers {
    // A package can't have files outside it as resources.
    static let libs = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent()
        .deletingLastPathComponent()
        .deletingLastPathComponent()
        .deletingLastPathComponent()
        .deletingLastPathComponent()
        .appending(path: "libs")

    static func object(at path: String) throws -> [String: Any] {
        let read = try JSONSerialization.jsonObject(with: Data(contentsOf: libs.appending(path: path)))
        guard let object = read as? [String: Any] else { throw Unreadable(path: path) }
        return object
    }

    static func answer(_ path: String) throws -> (status: Int, body: Data) {
        let file = try object(at: path)
        guard let status = file["status"] as? Int, let body = file["body"] else { throw Unreadable(path: path) }
        return (status, try JSONSerialization.data(withJSONObject: body))
    }

    static func files(in folder: String) throws -> [String] {
        try FileManager.default.contentsOfDirectory(atPath: libs.appending(path: folder).path)
            .filter { $0.hasSuffix(".json") }
            .sorted()
            .map { "\(folder)/\($0)" }
    }

    static func ruleCaseObjects(_ path: String) throws -> [[String: Any]] {
        guard let cases = try object(at: path)["cases"] as? [[String: Any]] else { throw Unreadable(path: path) }
        return cases.filter { ($0["builds"] as? [String])?.contains("ios") == true }
    }

    static func ruleCases<Rule: Decodable>(_ path: String) throws -> [Rule] {
        try JSONDecoder().decode([Rule].self, from: JSONSerialization.data(withJSONObject: ruleCaseObjects(path)))
    }

    static func readingCases<Rule: Decodable>(_ path: String) throws -> [(api: BoppinAPI, rule: Rule)] {
        try sentCases(path, field: "answer").map { answer, rule in
            (api(status: 200, body: try JSONSerialization.data(withJSONObject: answer)), rule)
        }
    }

    static func sentCases<Rule: Decodable>(_ path: String, field: String) throws -> [(sent: Any, rule: Rule)] {
        try zip(ruleCaseObjects(path), ruleCases(path)).map { object, rule in
            guard let sent = object[field] else { throw Unreadable(path: path) }
            return (sent, rule)
        }
    }

    struct NamedMusicApp: Decodable {
        let id: String
        let name: String
    }

    static func liveMessage(_ path: String) throws -> LiveMessage {
        guard let read = LiveMessage(json: try liveMessageText(path)) else { throw Unreadable(path: path) }
        return read
    }

    static func liveMessageText(_ path: String) throws -> Data {
        guard let message = try object(at: path)["message"] else { throw Unreadable(path: path) }
        return try JSONSerialization.data(withJSONObject: message)
    }

    static func api(answering path: String) throws -> BoppinAPI {
        let (status, body) = try answer(path)
        return api(status: status, body: body)
    }

    static func api(status: Int, body: Data, contentType: String = "application/json") -> BoppinAPI {
        BoppinAPI(base: BuildSettings.boppinDe) { request in
            (
                body,
                HTTPURLResponse(
                    url: request.url!, statusCode: status, httpVersion: nil, headerFields: ["Content-Type": contentType]
                )!
            )
        }
    }

    static func bop(_ path: String) async throws -> Bop {
        guard
            case .made(let bop, _) = try await api(answering: path).makeBop(
                from: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")
        else {
            throw Unreadable(path: path)
        }
        return bop
    }

    static func refusal(_ path: String) async throws -> Refusal {
        guard case .refused(let refusal) = try await api(answering: path).makeBop(from: "https://tidal.com/track/1")
        else {
            throw Unreadable(path: path)
        }
        return refusal
    }

    struct Unreadable: Error {
        let path: String
    }
}
