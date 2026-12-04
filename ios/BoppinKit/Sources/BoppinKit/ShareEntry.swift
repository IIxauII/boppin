import Foundation
import Observation
import Synchronization
import UniformTypeIdentifiers

/// The Share entry: "boppin" in a music app's share sheet. It makes the bop for what was shared and hands the
/// Second share sheet the short link alone, so a chat shows boppin's link preview. The rest of the boppin app
/// never opens.
@MainActor @Observable
public final class ShareEntry {
    public enum State: Equatable, Sendable {
        case bopping
        case refused(Refusal)
        /// The Second share sheet opens with this link and nothing beside it: never the website's `?made=1`.
        case handingOver(URL)

        public var refusal: Refusal? {
            if case .refused(let refusal) = self { refusal } else { nil }
        }
    }

    public private(set) var state = State.bopping

    private let makeBop: @Sendable (String) async -> PasteOutcome

    public init(api: BoppinAPI) {
        makeBop = { text in await api.makeBop(from: text) }
    }

    /// Makes the bop for `shared` as it came. The text is never logged or kept: shared text often names the sharer.
    public func bop(_ shared: String) async {
        state = .bopping
        switch await makeBop(shared) {
        case .made(let bop, _):
            state = .handingOver(PassOn(bop).link)
        case .refused(let refusal):
            state = .refused(refusal)
        }
    }
}

/// What a share sheet hands the Share entry, as the one text `POST /api/v1/bops` takes.
public enum SharedText {
    /// Most music apps share a text with one link in it, some the link alone, some a text and the link side by
    /// side (#53). A text with a link goes as it came; else the link; else the text, for the Worker to answer.
    public static func pick(texts: [String], links: [URL]) -> String {
        if let text = texts.first(where: { PasteBoxRules.onArrival($0, arrived: .pasted) == .bop }) { return text }
        if let link = links.first { return link.absoluteString }
        return texts.first { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty } ?? ""
    }

    /// Reads the share sheet's items and calls `done` once with `pick`'s text, on any queue.
    // A callback, not async: NSItemProvider calls back on a queue of its own, and a closure made on the main actor
    // would be taken for the main actor's and stop the extension there under Swift 6's checks.
    public static func read(_ items: [NSExtensionItem], done: @escaping @Sendable (String) -> Void) {
        let found = Found()
        let group = DispatchGroup()
        var order = 0
        for item in items {
            if let text = item.attributedContentText?.string {
                found.add(.text(text), at: order)
                order += 1
            }
            for provider in item.attachments ?? [] {
                let at = order
                order += 1
                let load: (String, @escaping @Sendable ((any NSSecureCoding)?) -> Piece?) -> Void = { type, piece in
                    group.enter()
                    provider.loadItem(forTypeIdentifier: type, options: nil) { item, _ in
                        if let piece = piece(item) { found.add(piece, at: at) }
                        group.leave()
                    }
                }
                if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
                    load(UTType.url.identifier) { link(in: $0).map(Piece.link) }
                } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
                    load(UTType.plainText.identifier) { text(in: $0).map(Piece.text) }
                }
            }
        }
        group.notify(queue: .global()) {
            let pieces = found.inOrder
            done(pick(
                texts: pieces.compactMap { if case .text(let text) = $0 { text } else { nil } },
                links: pieces.compactMap { if case .link(let link) = $0 { link } else { nil } }
            ))
        }
    }

    private static func link(in item: (any NSSecureCoding)?) -> URL? {
        let link: URL? = switch item {
        case let url as URL: url
        case let data as Data: URL(dataRepresentation: data, relativeTo: nil)
        case let string as String: URL(string: string)
        default: nil
        }
        // A file is no song link.
        return link.flatMap { $0.isFileURL ? nil : $0 }
    }

    private static func text(in item: (any NSSecureCoding)?) -> String? {
        switch item {
        case let string as String: string
        case let data as Data: String(data: data, encoding: .utf8)
        case let url as URL: url.absoluteString
        default: nil
        }
    }

    fileprivate enum Piece: Sendable {
        case text(String)
        case link(URL)
    }

    fileprivate final class Found: Sendable {
        private let pieces = Mutex<[Int: Piece]>([:])

        func add(_ piece: Piece, at order: Int) {
            pieces.withLock { $0[order] = piece }
        }

        var inOrder: [Piece] {
            pieces.withLock { pieces in pieces.keys.sorted().compactMap { pieces[$0] } }
        }
    }
}
