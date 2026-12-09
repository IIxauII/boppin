import UIKit

/// PROTOTYPE for #244, never merged: another app's share extension. It shows what it was handed, each item with its
/// attachments, their types and what each type loads as, and tells the run's helper
/// (`../../tools/prototype-own-entries/helper.mjs`) the same.
final class ReceivedViewController: UIViewController {
    private let helper = "http://localhost:8788"
    private let received = UITextView()

    private var name: String {
        Bundle.main.infoDictionary?["CFBundleDisplayName"] as? String ?? "Stand-in"
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        tell("stand-in-loaded")

        let title = UILabel()
        title.text = "\(name) received"
        title.font = .preferredFont(forTextStyle: .headline)
        let done = UIButton(type: .system, primaryAction: UIAction(title: "Done") { [weak self] _ in
            self?.extensionContext?.completeRequest(returningItems: nil)
        })
        done.accessibilityIdentifier = "stand-in-done"
        received.isEditable = false
        received.font = .monospacedSystemFont(ofSize: 12, weight: .regular)
        let stack = UIStackView(arrangedSubviews: [title, received, done])
        stack.axis = .vertical
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 20),
            stack.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 16),
            stack.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -16),
            stack.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -16),
        ])
        read()
    }

    private func read() {
        let items = extensionContext?.inputItems.compactMap { $0 as? NSExtensionItem } ?? []
        let group = DispatchGroup()
        let lock = NSLock()
        var loaded: [String: String] = [:]
        for (at, item) in items.enumerated() {
            for (attachmentAt, provider) in (item.attachments ?? []).enumerated() {
                // As an entry that asks for a URL object, not for a type's item.
                if provider.canLoadObject(ofClass: NSURL.self) {
                    group.enter()
                    _ = provider.loadObject(ofClass: NSURL.self) { value, error in
                        let read: String
                        if let url = value as? URL {
                            read = "URL \(url.absoluteString)"
                        } else {
                            read = "nothing: \(error?.localizedDescription ?? "no error")"
                        }
                        lock.lock()
                        loaded["\(at).\(attachmentAt).object"] = read
                        lock.unlock()
                        group.leave()
                    }
                }
                for identifier in provider.registeredTypeIdentifiers {
                    group.enter()
                    provider.loadItem(forTypeIdentifier: identifier, options: nil) { value, error in
                        let read: String
                        if let url = value as? URL {
                            read = "URL \(url.absoluteString)"
                        } else if let string = value as? String {
                            read = "String \(string)"
                        } else if let data = value as? Data {
                            read = "Data \(String(decoding: data.prefix(300), as: UTF8.self))"
                        } else if let value {
                            read = String(describing: type(of: value))
                        } else {
                            read = "nothing: \(error?.localizedDescription ?? "no error")"
                        }
                        lock.lock()
                        loaded["\(at).\(attachmentAt).\(identifier)"] = read
                        lock.unlock()
                        group.leave()
                    }
                }
            }
        }
        group.notify(queue: .main) {
            let said: [[String: Any]] = items.enumerated().map { at, item in
                let attachments: [[[String: String]]] = (item.attachments ?? []).enumerated().map { attachmentAt, provider in
                    let byType: [[String: String]] = provider.registeredTypeIdentifiers.map { identifier in
                        ["type": identifier, "loads": loaded["\(at).\(attachmentAt).\(identifier)"] ?? "never answered"]
                    }
                    return byType + [["type": "loadObject(ofClass: NSURL)", "loads": loaded["\(at).\(attachmentAt).object"] ?? "can't load one"]]
                }
                return [
                    "text": item.attributedContentText?.string ?? "",
                    "title": item.attributedTitle?.string ?? "",
                    "attachments": attachments,
                ]
            }
            let body = (try? JSONSerialization.data(withJSONObject: ["items": said], options: [.prettyPrinted, .sortedKeys])) ?? Data()
            self.received.text = String(decoding: body, as: UTF8.self)
            self.tell("diagnostics", body: body)
            self.tell("stand-in-shown")
        }
    }

    private func tell(_ step: String, body: Data? = nil) {
        guard var address = URLComponents(string: "\(helper)/\(body == nil ? "mark" : step)") else { return }
        address.queryItems = [URLQueryItem(name: "step", value: step), URLQueryItem(name: "who", value: name)]
        guard let url = address.url else { return }
        var request = URLRequest(url: url)
        if let body {
            request.httpMethod = "POST"
            request.httpBody = body
        }
        URLSession.shared.dataTask(with: request).resume()
    }
}
