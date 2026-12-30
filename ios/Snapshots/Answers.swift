import BoppinKit
import Foundation

enum Answers {
    static let libs = URL(fileURLWithPath: #filePath)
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

    static func failingAPI() -> BoppinAPI {
        BoppinAPI(base: BuildSettings.boppinDe) { _ in
            throw URLError(.notConnectedToInternet)
        }
    }

    static func notAnsweringAPI() -> BoppinAPI {
        api(status: 500, body: Data())
    }

    static func neverAnsweringAPI() -> BoppinAPI {
        BoppinAPI(base: BuildSettings.boppinDe) { _ in
            try await Task.sleep(for: .seconds(600))
            throw CancellationError()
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

    static func readBop(_ path: String) async throws -> Bop {
        guard case .success(let answer) = try await api(answering: path).readBop("Ab3dE9xZ") else {
            throw Unreadable(path: path)
        }
        return answer.bop
    }

    static func refusal(_ path: String) async throws -> Refusal {
        guard case .refused(let refusal) = try await api(answering: path).makeBop(from: "https://tidal.com/track/1")
        else {
            throw Unreadable(path: path)
        }
        return refusal
    }

    static func suggestions(_ path: String) async throws -> [Suggestion] {
        guard case .songs(let songs) = try await api(answering: path).suggestions(for: "words") else {
            throw Unreadable(path: path)
        }
        return songs
    }

    static func musicApps(_ path: String) async throws -> MusicApps {
        guard case .success(let musicApps) = try await api(answering: path).musicApps() else {
            throw Unreadable(path: path)
        }
        return musicApps
    }

    struct Unreadable: Error {
        let path: String
    }
}
