import Foundation

/// A bop as `POST /api/v1/bops` answers it: everything its Bop page shows (`../libs/bop/answers/README.md`).
public struct Bop: Decodable, Equatable, Hashable, Sendable {
    public let id: String
    /// The Receiver's address, never with the website's `?made=1`: what Copy and Share pass on.
    public let shortLink: URL
    public let title: String
    public let artist: String
    public let album: String?
    public let cover: URL?
    /// How many of `musicApps` come before More apps.
    public let shown: Int
    /// In the Worker's order for the request's country. Live links turn its search links real.
    public internal(set) var musicApps: [MusicAppLink]
}

// In an extension, so the memberwise initializer stays.
extension Bop {
    private enum CodingKeys: String, CodingKey {
        case id, shortLink, title, artist, album, cover, shown, musicApps
    }

    /// One unreadable link or cover costs that link or cover alone (`../libs/bop/cases/reading-a-bop.json`): a link a
    /// newer Worker writes differently still leaves the bop and its other links.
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

/// A music app's link on a bop. `id` is a String, not a closed list, so a music app a newer Worker adds still shows.
public struct MusicAppLink: Decodable, Equatable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let url: URL
    /// A Real link, not a Search link.
    public let real: Bool

    public init(id: String, name: String, url: URL, real: Bool) {
        self.id = id
        self.name = name
        self.url = url
        self.real = real
    }
}

/// Why a paste ended in no bop: a code the boppin app picks its text by, the values that text needs, and
/// whether trying again can help. Unknown codes are kept as they come (`Texts.says`).
public struct Refusal: Decodable, Equatable, Hashable, Sendable {
    public let code: String
    public let values: [String: String]
    public let canRetry: Bool
    /// What the Paste box says to paste instead, after the refusal's own text; nil when that says enough.
    public let pasteInstead: PasteInstead?

    public struct PasteInstead: Decodable, Equatable, Hashable, Sendable {
        /// `songLink` or `songLinkOrSong`.
        public let kind: String
        /// In the Worker's order.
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

    // A value that isn't text, which a newer Worker might send, is dropped rather than failing the refusal: a
    // known code's text then misses it and says the generic text.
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

    /// The Worker didn't answer at all: no connection, or the request timed out.
    public static let noConnection = Refusal(code: "noConnection", canRetry: true)
    /// An answer that isn't boppin's JSON, such as a bot challenge's page, counts as a music app not answering (#53).
    public static let notBoppinsAnswer = Refusal(code: "musicAppNotAnswering", canRetry: true)

    /// No answer at all (`noConnection`): it ends a wait as a refusal does, but with no sentence, Try again alone
    /// (`../libs/paste/cases/the-wait.json`).
    public var isNoAnswer: Bool {
        code == Self.noConnection.code
    }
}

public enum PasteOutcome: Equatable, Sendable {
    /// `looking` is true while a look for the bop runs.
    case made(Bop, looking: Bool)
    case refused(Refusal)
}

/// The Worker's API, as the boppin app and its share entry call it.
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

    /// Makes the bop for `text` as it came: a link, an ISRC, or the text a music app shares with a link in it.
    /// The text goes in the body, never the address, and is never logged: shared text often names the sharer.
    public func makeBop(from text: String) async -> PasteOutcome {
        switch await post(text, to: "api/v1/bops", as: BopAnswer.self) {
        case .success(let made): .made(made.bop, looking: made.looking)
        case .failure(let refusal): .refused(refusal)
        }
    }

    /// Every music app a bop can open in, in the Worker's order for the request's country: what the Saved music app is
    /// picked from. Asked for with nothing about the person, the Saved music app included.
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
        // By the body alone, not the status: a proxy's 200 can be a challenge page, and every Refusal says what it is.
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

/// What `GET /api/v1/music-apps` answers (`../libs/catalog/answers/README.md`).
public struct MusicApps: Decodable, Equatable, Sendable {
    /// How many of `musicApps` a Bop page shows before More apps.
    public let shown: Int
    public let musicApps: [MusicApp]

    public init(shown: Int, musicApps: [MusicApp]) {
        self.shown = shown
        self.musicApps = musicApps
    }
}

/// A music app a bop can open in. `id` is a String, not a closed list, as `MusicAppLink`'s.
public struct MusicApp: Decodable, Equatable, Hashable, Sendable {
    public let id: String
    public let name: String

    public init(id: String, name: String) {
        self.id = id
        self.name = name
    }
}

extension Refusal: Error {}

/// A bop as `POST /api/v1/bops` and `GET /api/v1/bops/<id>` answer it; `looking` is true while a look for it runs.
public struct BopAnswer: Decodable, Equatable, Sendable {
    public let bop: Bop
    public let looking: Bool
}

private struct RefusalAnswer: Decodable {
    let refusal: Refusal
}
