import BoppinKit
import UIKit

/// PROTOTYPE for #244, never merged: an action of boppin's that is only here to be listed, or not, in the Second
/// share sheet. Picked, it says its name and leaves by Done.
final class ActionViewController: UIViewController {
    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        OwnEntries.tell("action-opened")

        let name = UILabel()
        name.text = Bundle.main.infoDictionary?["CFBundleDisplayName"] as? String
        name.font = .preferredFont(forTextStyle: .title2)
        let done = UIButton(type: .system, primaryAction: UIAction(title: "Done") { [weak self] _ in
            self?.extensionContext?.completeRequest(returningItems: nil)
        })
        let stack = UIStackView(arrangedSubviews: [name, done])
        stack.axis = .vertical
        stack.spacing = 24
        stack.alignment = .center
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: view.centerYAnchor),
        ])
    }
}
