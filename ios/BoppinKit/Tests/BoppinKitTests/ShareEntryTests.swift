import BoppinKit
import Foundation
import Testing

private let english = Locale(identifier: "en_US")
private let german = Locale(identifier: "de_DE")

private actor Sent {
    var requests: [URLRequest] = []
    func add(_ request: URLRequest) { requests.append(request) }
}

private func api(answering path: String, sent: Sent) throws -> BoppinAPI {
    let (status, body) = try Answers.answer(path)
    return BoppinAPI(base: BuildSettings.boppinDe) { request in
        await sent.add(request)
        return (body, HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!)
    }
}

@Test @MainActor func theShareEntrySendsWhatWasSharedAsItCameAndHandsOverTheShortLinkAlone() async throws {
    let sent = Sent()
    let entry = ShareEntry(api: try api(answering: "bop/answers/saved/v1/bops/new-song.json", sent: sent))
    let shared = "Never Gonna Give You Up by Rick Astley\nhttps://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc"
    #expect(entry.state == .bopping)

    await entry.bop(shared)

    let request = try #require(await sent.requests.first)
    #expect(await sent.requests.count == 1)
    #expect(request.url == URL(string: "https://boppin.de/api/v1/bops")!)
    let sentBody = try JSONSerialization.jsonObject(with: try #require(request.httpBody)) as? [String: String]
    #expect(sentBody == ["text": shared])
    #expect(!String(decoding: try #require(request.httpBody), as: UTF8.self).contains("made"))
    #expect(entry.state == .handingOver(URL(string: "https://boppin.de/s/Ab3dE9xZ")!))
    guard case .handingOver(let link) = entry.state else { return }
    #expect(link.query == nil)
}

@Test @MainActor func aRefusedShareHandsNothingOver() async throws {
    let entry = ShareEntry(api: try api(answering: "paste/answers/saved/v1/bops/not-a-song.json", sent: Sent()))
    await entry.bop("https://open.spotify.com/album/4LH4d3cOWNNsVw41Gqt2kv")
    #expect(entry.state.refusal?.code == "notASong")
}

@Test func aRefusalInTheShareEntrySaysNothingAboutPasting() async throws {
    let refusal = try await Answers.refusal("paste/answers/saved/v1/bops/not-a-source-music-app.json")
    #expect(Texts.saysInShareEntry(refusal, locale: english) == "Tidal links can't be converted yet.")
    #expect(Texts.saysInShareEntry(refusal, locale: german) == "Links von Tidal lassen sich noch nicht umwandeln.")
}

@Test(arguments: [("en_US", "Close"), ("de_DE", "Schließen")])
func closeIsInTheDevicesLanguage(locale: String, expected: String) {
    var text = Texts.close
    text.locale = Locale(identifier: locale)
    #expect(String(localized: text) == expected)
}

// What music apps hand a share sheet (#53): most a text with one link in it, some the link alone, some both.
@Test(arguments: [
    (["Never Gonna Give You Up by Rick Astley https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc"], [], "Never Gonna Give You Up by Rick Astley https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc"),
    ([], ["https://music.apple.com/de/album/x/1?i=2"], "https://music.apple.com/de/album/x/1?i=2"),
    (["Listen to this on Deezer"], ["https://deezer.com/track/3135556"], "https://deezer.com/track/3135556"),
    (["Shared from Tidal", "https://tidal.com/browse/track/1"], ["https://tidal.com/track/9"], "https://tidal.com/browse/track/1"),
    (["  ", "USRC17607839"], [], "USRC17607839"),
    ([], [], ""),
])
func whatWasSharedGoesAsTheTextWithALinkElseTheLinkElseTheText(texts: [String], links: [String], expected: String) {
    #expect(SharedText.pick(texts: texts, links: links.map { URL(string: $0)! }) == expected)
}

@Test func aSharedTextAndAnAttachedLinkAreReadFromTheShareSheet() async {
    let item = NSExtensionItem()
    item.attributedContentText = NSAttributedString(string: "Listen to this on Deezer")
    item.attachments = [NSItemProvider(object: URL(string: "https://deezer.com/track/3135556")! as NSURL)]
    let read = await withCheckedContinuation { continuation in SharedText.read([item]) { continuation.resume(returning: $0) } }
    #expect(read == "https://deezer.com/track/3135556")
}

@Test func aSharedTextWithALinkInItIsReadAsItCame() async {
    let shared = "Never Gonna Give You Up by Rick Astley https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc"
    let item = NSExtensionItem()
    item.attachments = [NSItemProvider(object: shared as NSString)]
    let read = await withCheckedContinuation { continuation in SharedText.read([item]) { continuation.resume(returning: $0) } }
    #expect(read == shared)
}

@Test func nothingSharedIsReadAsNoText() async {
    let read = await withCheckedContinuation { continuation in SharedText.read([]) { continuation.resume(returning: $0) } }
    #expect(read == "")
}
