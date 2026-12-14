import SafariServices
import SwiftUI

/// PROTOTYPE for #387, never merged. A UI test launches the boppin app with `BOPPIN_PROTO=extension` to get this
/// screen in place of the Paste screen: it keeps `BOPPIN_PROTO_SAVED` in the app group as the Saved music app, for
/// the Safari extension's native part to read, and asks iOS about the extension.
struct ProtoExtensionScreen: View {
    static var asked: Bool { ProcessInfo.processInfo.environment["BOPPIN_PROTO"] == "extension" }
    static let extensionID = "boppin.safari"

    @State private var said = "nothing yet"

    var body: some View {
        VStack(spacing: 24) {
            Text("PROTOTYPE: the Safari extension")
                .font(.headline)
            Button("State") {
                Task { await state() }
            }
            Button("Open extension settings") {
                Task { await openSettings() }
            }
            Text(said)
                .font(.body.monospaced())
                .accessibilityIdentifier("proto-said")
        }
        .padding()
        .task {
            keep()
            await state()
        }
    }

    private func keep() {
        guard let saved = ProcessInfo.processInfo.environment["BOPPIN_PROTO_SAVED"] else { return }
        let group = UserDefaults(suiteName: "group.boppin.proto")
        group?.set(saved, forKey: "savedMusicApp")
        group?.set(Date().timeIntervalSince1970, forKey: "savedAt")
        let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.boppin.proto")
        tell("kept \(saved) in the group: \(group == nil ? "no group" : "read back \(group?.string(forKey: "savedMusicApp") ?? "nil")"), container \(container?.path ?? "none")")
    }

    private func state() async {
        guard #available(iOS 26.2, *) else {
            tell("state: below iOS 26.2")
            return
        }
        do {
            let state = try await SFSafariExtensionManager.stateOfExtension(withIdentifier: Self.extensionID)
            tell("state: enabled=\(state.isEnabled)")
        } catch {
            tell("state: \(error)")
        }
    }

    private func openSettings() async {
        guard #available(iOS 26.2, *) else {
            tell("open settings: below iOS 26.2")
            return
        }
        do {
            try await SFSafariSettings.openExtensionsSettings(forIdentifiers: [Self.extensionID])
            tell("open settings: done")
        } catch {
            tell("open settings: \(error)")
        }
    }

    private func tell(_ text: String) {
        said = text
        var asked = URLComponents(string: "http://localhost:8788/note")!
        asked.queryItems = [URLQueryItem(name: "who", value: "boppin app"), URLQueryItem(name: "what", value: text)]
        guard let url = asked.url else { return }
        URLSession.shared.dataTask(with: url).resume()
    }
}
