import BoppinKit
import SafariServices

/// The Safari extension's native part: `background.js` sends it each page that `cover.js` covered, and which sites Safari
/// lets the extension open.
final class SafariExtensionHandler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        let item = context.inputItems.first as? NSExtensionItem
        let message = item?.userInfo?[SFExtensionMessageKey]
        Catching.keepNote(message)
        let page = CaughtPage(message)
        // Nothing else holds the request's context.
        nonisolated(unsafe) let context = context
        Task { @MainActor in
            let response = NSExtensionItem()
            response.userInfo = [
                SFExtensionMessageKey: await Catching.answer(to: page, for: SavedMusicApp().musicApp)
            ]
            context.completeRequest(returningItems: [response])
        }
    }
}
