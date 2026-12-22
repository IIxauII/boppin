import BoppinKit
import SafariServices

/// The Safari extension's native part: `background.js` sends it each page that `cover.js` covered.
final class SafariExtensionHandler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        let item = context.inputItems.first as? NSExtensionItem
        let page = CaughtPage(item?.userInfo?[SFExtensionMessageKey])
        // Nothing else holds the request's context.
        nonisolated(unsafe) let context = context
        Task { @MainActor in
            let response = NSExtensionItem()
            response.userInfo = [SFExtensionMessageKey: await page?.answer(for: SavedMusicApp().musicApp) ?? [:]]
            context.completeRequest(returningItems: [response])
        }
    }
}
