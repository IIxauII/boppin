#if canImport(UIKit)
import UIKit

@MainActor
open class OpenInBoppinController: OpeningController {
    override func take(_ shared: String) {
        opens(PasteAddress(text: shared)?.url)
    }
}
#endif
