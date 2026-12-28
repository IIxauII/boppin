import Foundation
import Synchronization
import UniformTypeIdentifiers

public enum SharedText {
    /// Most music apps share a text with a link in it, some the link alone, some a text and a link side by side (#53).
    public static func pick(texts: [String], links: [URL]) -> String {
        if let text = texts.first(where: { PasteBoxRules.onArrival($0, arrived: .pasted) == .bop }) { return text }
        if let link = links.first { return link.absoluteString }
        return texts.first { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty } ?? ""
    }

    // A callback, not async: NSItemProvider calls back on a queue of its own, where Swift 6's checks stop the extension
    // if the closure was made on the main actor.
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
            done(
                pick(
                    texts: pieces.compactMap { if case .text(let text) = $0 { text } else { nil } },
                    links: pieces.compactMap { if case .link(let link) = $0 { link } else { nil } }
                ))
        }
    }

    private static func link(in item: (any NSSecureCoding)?) -> URL? {
        let link: URL? =
            switch item {
            case let url as URL: url
            case let data as Data:
                data.count <= PasteBoxRules.longestPaste * 4 ? URL(dataRepresentation: data, relativeTo: nil) : nil
            case let string as String: URL(string: string)
            default: nil
            }
        return link.flatMap { $0.isFileURL ? nil : $0 }
    }

    private static func text(in item: (any NSSecureCoding)?) -> String? {
        switch item {
        case let string as String: string
        case let data as Data:
            data.count <= PasteBoxRules.longestPaste * 4 ? String(data: data, encoding: .utf8) : nil
        case let url as URL: url.isFileURL ? nil : url.absoluteString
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
