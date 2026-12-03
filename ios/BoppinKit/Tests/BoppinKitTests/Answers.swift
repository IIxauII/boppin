import BoppinKit
import Foundation

/// The Worker's saved and hand-written answers in `../libs/<subject>/answers/`, read as the Worker answered them
/// (root `CLAUDE.md`, "Saved answers").
enum Answers {
    static let libs = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent()  // BoppinKitTests
        .deletingLastPathComponent()  // Tests
        .deletingLastPathComponent()  // BoppinKit
        .deletingLastPathComponent()  // ios
        .deletingLastPathComponent()  // the repo
        .appending(path: "libs")

    /// `bop/answers/saved/v1/bops/new-song.json`'s status and body.
    static func answer(_ path: String) throws -> (status: Int, body: Data) {
        let file = try JSONSerialization.jsonObject(with: Data(contentsOf: libs.appending(path: path))) as? [String: Any]
        guard let status = file?["status"] as? Int, let body = file?["body"] else { throw Unreadable(path: path) }
        return (status, try JSONSerialization.data(withJSONObject: body))
    }

    /// The `.json` files directly in `folder`, by name.
    static func files(in folder: String) throws -> [String] {
        try FileManager.default.contentsOfDirectory(atPath: libs.appending(path: folder).path)
            .filter { $0.hasSuffix(".json") }
            .sorted()
            .map { "\(folder)/\($0)" }
    }

    /// The API, answering every call with the saved answer at `path`.
    static func api(answering path: String) throws -> BoppinAPI {
        let (status, body) = try answer(path)
        return api(status: status, body: body)
    }

    static func api(status: Int, body: Data, contentType: String = "application/json") -> BoppinAPI {
        BoppinAPI(base: BuildSettings.boppinDe) { request in
            (body, HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: ["Content-Type": contentType])!)
        }
    }

    /// The bop a saved answer makes.
    static func bop(_ path: String) async throws -> Bop {
        guard case .made(let bop, _) = try await api(answering: path).makeBop(from: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC") else {
            throw Unreadable(path: path)
        }
        return bop
    }

    /// The refusal a saved answer refuses with.
    static func refusal(_ path: String) async throws -> Refusal {
        guard case .refused(let refusal) = try await api(answering: path).makeBop(from: "https://tidal.com/track/1") else {
            throw Unreadable(path: path)
        }
        return refusal
    }

    struct Unreadable: Error {
        let path: String
    }
}
