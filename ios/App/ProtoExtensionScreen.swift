import SafariServices
import SwiftUI

/// PROTOTYPE for #387, never merged. A UI test launches the boppin app with `BOPPIN_PROTO=extension` to get this
/// screen in place of the Paste screen: it keeps `BOPPIN_PROTO_SAVED` in the app group as the Saved music app, for
/// the Safari extension's native part to read, and asks iOS about the extension.
struct ProtoExtensionScreen: View {
    static var asked: Bool { ProcessInfo.processInfo.environment["BOPPIN_PROTO"] == "extension" }
    static let extensionID = "boppin.safari"

    @State private var said = "nothing yet"
    @State private var found = "not read yet"
    @Environment(\.scenePhase) private var scenePhase
    /// #406: opened once, as the boppin app would keep it, so a read after coming back is the running app's.
    private static let group = UserDefaults(suiteName: "group.boppin.proto")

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
            // #406: the setup page's second step, a song's page opened by the boppin app's plain open call.
            Button("Open a song") {
                guard let song = ProcessInfo.processInfo.environment["BOPPIN_PROTO_SONG"].flatMap(URL.init(string:)) else { return }
                UIApplication.shared.open(song) { opened in tell("opened the song: \(opened)") }
            }
            Text(found)
                .font(.footnote.monospaced())
                .accessibilityIdentifier("proto-found")
            Text(said)
                .font(.body.monospaced())
                .accessibilityIdentifier("proto-said")
        }
        .padding()
        .onChange(of: scenePhase, initial: true) { _, phase in
            if phase == .active { look() }
        }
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

    private func look() {
        let now = Date().timeIntervalSince1970
        let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.boppin.proto")
        found = ["started", "allowed", "ran"].map { what in
            let at = Self.group?.double(forKey: "\(what)At") ?? 0
            let file = container.flatMap { try? String(contentsOf: $0.appendingPathComponent("\(what).txt"), encoding: .utf8) }
            return "\(what): " + (at == 0 ? "no" : String(format: "%.1f s ago", now - at)) + ", file \(file == nil ? "no" : "yes"), said \(Self.group?.string(forKey: "\(what)Allowed") ?? "nothing")"
        }.joined(separator: "\n")
        send("looked in the group: " + found.replacingOccurrences(of: "\n", with: " | "))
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
        send(text)
    }

    private func send(_ text: String) {
        var asked = URLComponents(string: "http://localhost:8788/note")!
        asked.queryItems = [URLQueryItem(name: "who", value: "boppin app"), URLQueryItem(name: "what", value: text)]
        guard let url = asked.url else { return }
        URLSession.shared.dataTask(with: url).resume()
    }
}
