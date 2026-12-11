import BoppinKit
import UIKit

/// Open in boppin's entry point, as iOS asks of an action extension: BoppinKit's `OpenInBoppinController` does all of
/// it but the open call itself, so unit tests reach what each of iOS's answers leads to.
final class OpenViewController: OpenInBoppinController {
    /// As Firefox's extensions do: up the responder chain to `UIApplication`, then `open`. An extension is built with
    /// `APPLICATION_EXTENSION_API_ONLY`, which hides `open` from Swift, so it is reached by its selector (#254).
    override func open(_ address: URL, answered: @escaping @Sendable (Bool) -> Void) -> OpenInBoppin.Reached {
        var responder: UIResponder? = self
        while let current = responder, !(current is UIApplication) {
            responder = current.next
        }
        guard let application = responder as? UIApplication else { return .noApplication }
        let selector = NSSelectorFromString("openURL:options:completionHandler:")
        guard application.responds(to: selector), let method = application.method(for: selector) else { return .noCall }
        typealias Answered = @convention(block) @Sendable (Bool) -> Void
        typealias OpenCall = @convention(c) (AnyObject, Selector, NSURL, NSDictionary, Answered?) -> Void
        let heard: Answered = { opened in answered(opened) }
        unsafeBitCast(method, to: OpenCall.self)(application, selector, address as NSURL, NSDictionary(), heard)
        return .asked
    }
}
