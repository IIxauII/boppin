import BoppinKit
import UIKit

final class OpenMusicAppViewController: OpenInMyMusicAppController {
    override func open(_ address: URL, answered: @escaping @Sendable (Bool) -> Void) -> OpenCall.Reached {
        askIOS(toOpen: address, answered: answered)
    }
}
