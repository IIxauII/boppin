import BoppinKit
import UIKit

/// Open in boppin's entry point, as iOS asks of an action extension: BoppinKit's `OpenInBoppinController` does all of
/// it but the open call itself, so unit tests reach what each of iOS's answers leads to.
final class OpenViewController: OpenInBoppinController {
    /// As Firefox's extensions do: up the responder chain to `UIApplication`, then `open`. An extension is built with
    /// `APPLICATION_EXTENSION_API_ONLY`, which hides `open` from Swift, so it is reached by its selector (#254).
    override func open(_ address: URL, answered: @escaping @Sendable (Bool) -> Void) -> OpenInBoppin.Reached {
        // PROTOTYPE for #386, never merged: shared from the helper's page, whose address names another app's link
        // after `to=`, the action opens that link in place of `boppin://`, by the same call.
        let target = Self.prototypeTarget(in: address)
        let opening = target ?? address
        let tellsFirst: @Sendable (Bool) -> Void = { opened in
            guard let target else { return answered(opened) }
            ProtoNote.say("iOS answered \(opened)", target) { answered(opened) }
        }
        if let target {
            ProtoNote.say("asks iOS to open", target) {}
        }
        var responder: UIResponder? = self
        while let current = responder, !(current is UIApplication) {
            responder = current.next
        }
        guard let application = responder as? UIApplication else { return .noApplication }
        let selector = NSSelectorFromString("openURL:options:completionHandler:")
        guard application.responds(to: selector), let method = application.method(for: selector) else { return .noCall }
        typealias Answered = @convention(block) @Sendable (Bool) -> Void
        typealias OpenCall = @convention(c) (AnyObject, Selector, NSURL, NSDictionary, Answered?) -> Void
        let heard: Answered = { opened in tellsFirst(opened) }
        unsafeBitCast(method, to: OpenCall.self)(application, selector, opening as NSURL, NSDictionary(), heard)
        return .asked
    }

    private static func prototypeTarget(in address: URL) -> URL? {
        guard let text = PasteAddress(address)?.text else { return nil }
        for piece in text.components(separatedBy: .whitespacesAndNewlines) {
            guard piece.contains("/song?"), let shared = URLComponents(string: piece),
                  let to = shared.queryItems?.first(where: { $0.name == "to" })?.value, let target = URL(string: to)
            else { continue }
            return target
        }
        return nil
    }
}

/// PROTOTYPE for #386, never merged: tells the run's helper what the action did. `then` runs once the helper has
/// heard, or after 2 s: the action ends on iOS's answer, and a request still under way would end with it.
enum ProtoNote {
    static func say(_ what: String, _ target: URL, then: @escaping @Sendable () -> Void) {
        var asked = URLComponents(string: "http://localhost:8788/note")!
        asked.queryItems = [
            URLQueryItem(name: "who", value: "Open in boppin (prototype)"),
            URLQueryItem(name: "what", value: what),
            URLQueryItem(name: "target", value: target.absoluteString),
        ]
        guard let url = asked.url else { return then() }
        var request = URLRequest(url: url)
        request.timeoutInterval = 2
        URLSession.shared.dataTask(with: request) { _, _, _ in then() }.resume()
    }
}
