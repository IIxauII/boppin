#if canImport(UIKit)
import UIKit

@MainActor
open class OpenInBoppinController: OpeningController {
    override func take(_ shared: String) {
        finish(opening: PasteAddress(text: shared)?.url)
    }
}
#endif
