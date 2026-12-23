import BoppinKit
import UIKit

extension UIApplication {
    /// A link no app takes opens in the browser, where Catching would send the person back to their Saved music app.
    func openMusicAppLink(_ link: URL) {
        let link = BuildSettings.main.musicAppLink(link)
        open(link, options: [.universalLinksOnly: true]) { taken in
            if !taken { self.open(CaughtPage.leftAlone(link)) }
        }
    }
}
