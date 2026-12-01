import BoppinKit
import UIKit

// Stands in for the real entry: waits, then opens the share sheet again by itself with the short link.
final class ShareViewController: UIViewController {
    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let label = UILabel(frame: CGRect(x: 20, y: 80, width: 320, height: 40))
        label.text = "boppin is making the link"
        label.accessibilityIdentifier = "boppin-waiting"
        view.addSubview(label)
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        Task { @MainActor in
            try? await Task.sleep(for: .seconds(2))
            let sheet = UIActivityViewController(activityItems: [ShortLink(id: "abc").url], applicationActivities: nil)
            present(sheet, animated: true)
        }
    }
}
