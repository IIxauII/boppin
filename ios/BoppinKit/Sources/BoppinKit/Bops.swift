import Foundation

public struct Bop: Equatable, Hashable, Sendable {
    public let id: String
    public let shortLink: URL
    public let title: String
    public let artist: String
    public let album: String?
    public let cover: URL?
    public let shown: Int
    public internal(set) var musicApps: [MusicAppLink]

    init(_ sent: SentBop) throws {
        guard ReceiverAddress.isShareID(sent.id) else { throw URLError(.badURL) }
        id = sent.id
        shortLink = try URL(sent: sent.shortLink)
        title = sent.title
        artist = sent.artist
        album = sent.album
        cover = try sent.cover.map(URL.init(sent:))
        shown = sent.shown
        musicApps = try sent.musicApps.map(MusicAppLink.init)
    }
}

public struct MusicAppLink: Equatable, Hashable, Sendable {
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

    init(_ sent: SentMusicAppLink) throws {
        self.init(id: sent.id, name: sent.name, url: try URL(sent: sent.url), real: sent.real)
    }
}

public struct Refusal: Equatable, Hashable, Sendable {
    public let code: String
    public let values: [String: String]
    public let canRetry: Bool
    public let pasteInstead: PasteInstead?

    public struct PasteInstead: Equatable, Hashable, Sendable {
        public let kind: String
        public let musicApps: [SourceMusicApp]

        public init(kind: String, musicApps: [SourceMusicApp]) {
            self.kind = kind
            self.musicApps = musicApps
        }

        init(_ sent: SentPasteInstead) {
            self.init(kind: sent.kind, musicApps: sent.musicApps.map(SourceMusicApp.init))
        }
    }

    public struct SourceMusicApp: Equatable, Hashable, Sendable {
        public let id: String
        public let name: String

        public init(id: String, name: String) {
            self.id = id
            self.name = name
        }

        init(_ sent: SentMusicApp) {
            self.init(id: sent.id, name: sent.name)
        }
    }

    public init(code: String, values: [String: String] = [:], canRetry: Bool, pasteInstead: PasteInstead? = nil) {
        self.code = code
        self.values = values
        self.canRetry = canRetry
        self.pasteInstead = pasteInstead
    }

    init(_ sent: SentRefusal) {
        self.init(
            code: sent.code, values: sent.values, canRetry: sent.canRetry,
            pasteInstead: sent.pasteInstead.map(PasteInstead.init))
    }

    public static let noConnection = Refusal(code: "noConnection", canRetry: true)
    /// An answer that can't be read whole, such as a bot challenge's page.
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
        switch await post(text, to: "api/v1/bops", read: BopAnswer.init) {
        case .success(let made): .made(made.bop, looking: made.looking)
        case .failure(let refusal): .refused(refusal)
        }
    }

    /// Asks with nothing about the person, so never with the Saved music app.
    public func musicApps() async -> Result<MusicApps, Refusal> {
        await answer(to: apiRequest("api/v1/music-apps"), read: MusicApps.init)
    }

    func post<Sent: Decodable, Answer>(_ text: String, to path: String, read: (Sent) throws -> Answer) async
        -> Result<Answer, Refusal>
    {
        var request = apiRequest(path)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONEncoder().encode(["text": text])
        return await answer(to: request, read: read)
    }

    func answer<Sent: Decodable, Answer>(to request: URLRequest, read: (Sent) throws -> Answer) async
        -> Result<Answer, Refusal>
    {
        let data: Data
        do {
            data = try await transport(request).0
        } catch {
            return .failure(.noConnection)
        }
        // By the body, not the status: a proxy's 200 can be a challenge page.
        let decoder = JSONDecoder()
        if let answered = try? read(decoder.decode(Sent.self, from: data)) {
            return .success(answered)
        }
        if let refused = try? decoder.decode(SentRefusalAnswer.self, from: data) {
            return .failure(Refusal(refused.refusal))
        }
        return .failure(.notBoppinsAnswer)
    }

    func apiRequest(_ url: URL) -> URLRequest {
        var request = URLRequest(url: url)
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue(Boppin.userAgent, forHTTPHeaderField: "User-Agent")
        return request
    }

    func apiRequest(_ path: String) -> URLRequest {
        apiRequest(base.appending(path: path))
    }
}

public struct MusicApps: Equatable, Sendable {
    public let shown: Int
    public let musicApps: [MusicApp]

    public init(shown: Int, musicApps: [MusicApp]) {
        self.shown = shown
        self.musicApps = musicApps
    }

    init(_ sent: SentMusicAppsAnswer) {
        self.init(shown: sent.shown, musicApps: sent.musicApps.map(MusicApp.init))
    }
}

public struct MusicApp: Equatable, Hashable, Sendable {
    public let id: String
    public let name: String

    public init(id: String, name: String) {
        self.id = id
        self.name = name
    }

    init(_ sent: SentMusicApp) {
        self.init(id: sent.id, name: sent.name)
    }
}

extension Refusal: Error {}

public struct BopAnswer: Equatable, Sendable {
    public let bop: Bop
    public let looking: Bool

    init(_ sent: SentBopAnswer) throws {
        bop = try Bop(sent.bop)
        looking = sent.looking
    }
}
