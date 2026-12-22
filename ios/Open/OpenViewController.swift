import BoppinKit
import UIKit

final class OpenViewController: OpenInBoppinController {
    override func open(_ address: URL, answered: @escaping @Sendable (Bool) -> Void) -> OpenCall.Reached {
        askIOS(toOpen: address, answered: answered)
    }
}
