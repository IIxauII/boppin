import Foundation

public struct Bop: Decodable, Equatable, Hashable, Sendable {
    public let id: String
    public let shortLink: URL
    public let title: String
    public let artist: String
    public let album: String?
    public let cover: URL?
    public let shown: Int
    public internal(set) var musicApps: [MusicAppLink]
}

// In an extension, so the memberwise initializer stays.
extension Bop {
    private enum CodingKeys: String, CodingKey {
        case id, shortLink, title, artist, album, cover, shown, musicApps
    }

    /// A newer Worker may write a link or cover differently: that costs the link or cover alone, not the bop.
    public init(from decoder: any Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        shortLink = try container.decode(URL.self, forKey: .shortLink)
        title = try container.decode(String.self, forKey: .title)
        artist = try container.decode(String.self, forKey: .artist)
        album = try container.decodeIfPresent(String.self, forKey: .album)
        cover = try? container.decodeIfPresent(URL.self, forKey: .cover)
        shown = try container.decode(Int.self, forKey: .shown)
        musicApps = try container.decode([LinkOrNot].self, forKey: .musicApps).compactMap(\.link)
    }

    private struct LinkOrNot: Decodable {
        let link: MusicAppLink?

        init(from decoder: any Decoder) throws {
            link = try? MusicAppLink(from: decoder)
        }
    }
}

public struct MusicAppLink: Decodable, Equatable, Hashable, Sendable {
    /// Not an enum, so a music app a newer Worker adds still shows.
    public let id: String
    public let name: String
    public let url: URL
    public let real: Bool

    public init(id: String, name: String, url: URL, real: Bool) {
        self.id = id
        self.name = name
        self.url = url
        self.real = real
    }
}

public struct Refusal: Decodable, Equatable, Hashable, Sendable {
    public let code: String
    public let values: [String: String]
    public let canRetry: Bool
    public let pasteInstead: PasteInstead?

    public struct PasteInstead: Decodable, Equatable, Hashable, Sendable {
        public let kind: String
        public let musicApps: [SourceMusicApp]

        public init(kind: String, musicApps: [SourceMusicApp]) {
            self.kind = kind
            self.musicApps = musicApps
        }
    }

    public struct SourceMusicApp: Decodable, Equatable, Hashable, Sendable {
        public let id: String
        public let name: String

        public init(id: String, name: String) {
            self.id = id
            self.name = name
        }
    }

    public init(code: String, values: [String: String] = [:], canRetry: Bool, pasteInstead: PasteInstead? = nil) {
        self.code = code
        self.values = values
        self.canRetry = canRetry
        self.pasteInstead = pasteInstead
    }

    private enum CodingKeys: String, CodingKey {
        case code, values, canRetry, pasteInstead
    }

    // A newer Worker might send a value that isn't text: dropping it keeps the refusal.
    public init(from decoder: any Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        code = try container.decode(String.self, forKey: .code)
        values = try container.decode([String: TextOrNot].self, forKey: .values).compactMapValues(\.text)
        canRetry = try container.decode(Bool.self, forKey: .canRetry)
        pasteInstead = try container.decodeIfPresent(PasteInstead.self, forKey: .pasteInstead)
    }

    private struct TextOrNot: Decodable {
        let text: String?

        init(from decoder: any Decoder) throws {
            text = try? decoder.singleValueContainer().decode(String.self)
        }
    }

    public static let noConnection = Refusal(code: "noConnection", canRetry: true)
    /// An answer that isn't boppin's JSON, such as a bot challenge's page.
    public static let notBoppinsAnswer = Refusal(code: "musicAppNotAnswering", canRetry: true)

    public var isNoAnswer: Bool {
        code == Self.noConnection.code
    }
}

public enum PasteOutcome: Equatable, Sendable {
    case made(Bop, looking: Bool)
    case refused(Refusal)
}

public struct BoppinAPI: Sendable {
    public typealias Transport = @Sendable (URLRequest) async throws -> (Data, URLResponse)

    let base: URL
    let transport: Transport

    public init(
        base: URL, transport: @escaping Transport = { request in try await URLSession.shared.data(for: request) }
    ) {
        self.base = base
        self.transport = transport
    }

    /// The text goes in the body, never the address, and is never logged: shared text often names the sharer.
    public func makeBop(from text: String) async -> PasteOutcome {
        switch await post(text, to: "api/v1/bops", as: BopAnswer.self) {
        case .success(let made): .made(made.bop, looking: made.looking)
        case .failure(let refusal): .refused(refusal)
        }
    }

    /// Asks with nothing about the person, so never with the Saved music app.
    public func musicApps() async -> Result<MusicApps, Refusal> {
        await answer(to: apiRequest("api/v1/music-apps"), as: MusicApps.self)
    }

    func post<Answer: Decodable>(_ text: String, to path: String, as _: Answer.Type) async -> Result<Answer, Refusal> {
        var request = apiRequest(path)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONEncoder().encode(["text": text])
        return await answer(to: request, as: Answer.self)
    }

    func answer<Answer: Decodable>(to request: URLRequest, as _: Answer.Type) async -> Result<Answer, Refusal> {
        let data: Data
        do {
            data = try await transport(request).0
        } catch {
            return .failure(.noConnection)
        }
        // By the body, not the status: a proxy's 200 can be a challenge page.
        let decoder = JSONDecoder()
        if let answered = try? decoder.decode(Answer.self, from: data) {
            return .success(answered)
        }
        if let refused = try? decoder.decode(RefusalAnswer.self, from: data) {
            return .failure(refused.refusal)
        }
        return .failure(.notBoppinsAnswer)
    }

    func apiRequest(_ path: String) -> URLRequest {
        var request = URLRequest(url: base.appending(path: path))
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue(Boppin.userAgent, forHTTPHeaderField: "User-Agent")
        return request
    }
}

public struct MusicApps: Decodable, Equatable, Sendable {
    public let shown: Int
    public let musicApps: [MusicApp]

    public init(shown: Int, musicApps: [MusicApp]) {
        self.shown = shown
        self.musicApps = musicApps
    }
}

public struct MusicApp: Decodable, Equatable, Hashable, Sendable {
    public let id: String
    public let name: String

    public init(id: String, name: String) {
        self.id = id
        self.name = name
    }
}

extension Refusal: Error {}

public struct BopAnswer: Decodable, Equatable, Sendable {
    public let bop: Bop
    public let looking: Bool
}

private struct RefusalAnswer: Decodable {
    let refusal: Refusal
}
