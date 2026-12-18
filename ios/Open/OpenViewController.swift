import BoppinKit
import UIKit

final class OpenViewController: OpenInBoppinController {
    /// An extension is built with `APPLICATION_EXTENSION_API_ONLY`, which hides `UIApplication.open` from Swift, so it
    /// is reached by its selector up the responder chain, as Firefox's extensions do (#254).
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
