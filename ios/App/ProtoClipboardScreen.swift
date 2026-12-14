import AppIntents
import SwiftUI
import UIKit

/// PROTOTYPE for #386, never merged: what the boppin app in front is asked when it reads what was copied. A UI test
/// launches the boppin app with `BOPPIN_PROTO=clipboard` to get this screen in place of the Paste screen.
struct ProtoClipboardScreen: View {
    static var asked: Bool { ProcessInfo.processInfo.environment["BOPPIN_PROTO"] == "clipboard" }

    @State private var said = "nothing yet"
    @State private var reads = 0
    @Environment(\.openURL) private var openURL

    var body: some View {
        VStack(spacing: 24) {
            Text("PROTOTYPE: what was copied")
                .font(.headline)
            Button("Probe") {
                tell("probe: \(ProtoApp.probeClipboard())")
            }
            // A moment after the tap: the read holds the main thread while iOS asks, and a UI test's tap that ends
            // inside it waited a minute for the app to come back.
            Button("Read") {
                Task { @MainActor in
                    try? await Task.sleep(for: .seconds(1.5))
                    reads += 1
                    tell("read \(reads): \(ProtoApp.readClipboard())")
                }
            }
            PasteButton(payloadType: String.self) { strings in
                tell("paste button: \(strings.first ?? "nil")")
            }
            Button("Settings") {
                if let settings = URL(string: UIApplication.openSettingsURLString) {
                    openURL(settings)
                }
            }
            Text(said)
                .font(.body.monospaced())
                .accessibilityIdentifier("proto-said")
        }
        .buttonStyle(.borderedProminent)
        .padding()
    }

    private func tell(_ what: String) {
        said = what
        Task { await ProtoNotes.say("boppin app in front", what) }
    }
}

/// The same intents as App Shortcuts, which the Shortcuts app lists with nothing set up.
struct ProtoShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: ProtoOpenURLIntent(),
            phrases: ["Proto open link with \(.applicationName)"],
            shortTitle: "Proto open link",
            systemImageName: "arrow.up.forward.app"
        )
        AppShortcut(
            intent: ProtoDynamicIntent(),
            phrases: ["Proto come forward with \(.applicationName)"],
            shortTitle: "Proto come forward",
            systemImageName: "arrow.up.to.line"
        )
        AppShortcut(
            intent: ProtoBackgroundIntent(),
            phrases: ["Proto in the background with \(.applicationName)"],
            shortTitle: "Proto in the background",
            systemImageName: "moon"
        )
    }
}
