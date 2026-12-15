import Foundation
import SafariServices

/// PROTOTYPE for #387, never merged: the extension's native part. The background script asks it for the Saved music
/// app; it reads the value the boppin app left in the app group, while the boppin app needn't run.
final class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        let started = Date()
        let item = context.inputItems.first as? NSExtensionItem
        let message = item?.userInfo?[SFExtensionMessageKey]
        let group = UserDefaults(suiteName: "group.boppin.proto")
        let saved = group?.string(forKey: "savedMusicApp")
        let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.boppin.proto")
        // #406: what the background script says happened ("started" or "ran") is left in the group with its time, in the
        // shared defaults and as a file, for the boppin app to find.
        let said = message as? [String: Any]
        var wrote = "nothing"
        if let what = said?["leave"] as? String {
            let now = Date().timeIntervalSince1970
            group?.set(now, forKey: "\(what)At")
            group?.set(said?["allowed"] as? String ?? "not said", forKey: "\(what)Allowed")
            var file = "no container"
            if let container {
                do {
                    try Data("\(now)".utf8).write(to: container.appendingPathComponent("\(what).txt"))
                    file = "written"
                } catch {
                    file = "\(error)"
                }
            }
            wrote = "\(what) at \(now), read back \(group?.double(forKey: "\(what)At") ?? 0), file \(file)"
        }
        let answer: [String: Any] = [
            "saved": saved ?? "",
            "savedAt": group?.double(forKey: "savedAt") ?? 0,
            "groupOpened": group != nil,
            "container": container?.path ?? "none",
            "asked": "\(message ?? "nothing")",
            "wrote": wrote,
            "nativeMs": Int(Date().timeIntervalSince(started) * 1000),
        ]
        note(["who": "native part", "what": said?["leave"] == nil ? "asked" : "left a note", "case": said?["case"] as? String ?? "", "wrote": wrote, "saved": saved ?? "nothing", "container": container?.path ?? "none", "message": "\(message ?? "nothing")"])
        let response = NSExtensionItem()
        response.userInfo = [SFExtensionMessageKey: answer]
        context.completeRequest(returningItems: [response], completionHandler: nil)
    }

    private func note(_ items: [String: String]) {
        var asked = URLComponents(string: "http://localhost:8788/note")!
        asked.queryItems = items.map { URLQueryItem(name: $0.key, value: $0.value) }
        guard let url = asked.url else { return }
        URLSession.shared.dataTask(with: url).resume()
    }
}
