import AppIntents
import Foundation
import UIKit

// PROTOTYPE for #386, never merged: the intents a control, an App Shortcut and a person's own shortcut run, in the
// boppin app and in its control extension both, as Apple asks of an intent that opens the app. Each tells the run's
// helper (`../tools/prototype-ways-in/helper.mjs`) what it did and in which process, and reads from it which link to
// open: a control's intent takes no parameter a test could set.

enum ProtoNotes {
    static let helper = "http://localhost:8788"

    static var process: String { Bundle.main.bundleIdentifier ?? "no bundle" }

    static func say(_ who: String, _ what: String, _ more: [String: String] = [:]) async {
        var items = [URLQueryItem(name: "who", value: who), URLQueryItem(name: "what", value: what), URLQueryItem(name: "process", value: process)]
        items += more.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) }
        if Task.isCancelled { items.append(URLQueryItem(name: "the intent's task", value: "cancelled")) }
        _ = await get("note", items)
    }

    /// The mode the test set before it pressed.
    static func mode() async -> String {
        await get("mode", []) ?? "helper not reached"
    }

    /// The link a mode stands for: the stand-in music app's own scheme, an https link an installed app takes (Maps:
    /// the one such app a runner's simulator has), or a web page no app takes.
    static func target(for mode: String) -> URL {
        if mode.contains("maps") { return URL(string: "https://maps.apple.com/?q=Brandenburg+Gate")! }
        if mode.contains("web") { return URL(string: "\(helper)/song?landed=\(mode.replacingOccurrences(of: " ", with: "-"))")! }
        return URL(string: "standin-music://song/\(mode.replacingOccurrences(of: " ", with: "-"))")!
    }

    private static func get(_ path: String, _ items: [URLQueryItem]) async -> String? {
        guard var asked = URLComponents(string: "\(helper)/\(path)") else { return nil }
        if !items.isEmpty { asked.queryItems = items }
        guard let url = asked.url else { return nil }
        var request = URLRequest(url: url)
        request.timeoutInterval = 3
        // Not URLSession's async call, which a cancelled task never sends: the Shortcuts app cancelled an intent it
        // had stopped waiting for, and what that intent still did never reached the helper.
        return await withCheckedContinuation { done in
            URLSession.shared.dataTask(with: request) { data, _, _ in
                done.resume(returning: data.flatMap { String(data: $0, encoding: .utf8) })
            }.resume()
        }
    }
}

enum ProtoApp {
    /// What an app learns of the clipboard with no question asked.
    @MainActor static func probeClipboard() -> String {
        let board = UIPasteboard.general
        return "hasStrings=\(board.hasStrings) hasURLs=\(board.hasURLs) items=\(board.numberOfItems) changeCount=\(board.changeCount)"
    }

    /// The direct read, which iOS asks about when another app copied.
    @MainActor static func readClipboard() -> String {
        let started = Date.now
        let board = UIPasteboard.general
        let text = board.string
        let took = String(format: "%.1f", Date.now.timeIntervalSince(started))
        return "string=\(text ?? "nil") (answered after \(took) s) url=\(board.url?.absoluteString ?? "nil") types=\(board.types.joined(separator: ","))"
    }

    @MainActor static func state() -> String {
        #if PROTO_WIDGET
        return "the control extension has no app state"
        #else
        switch UIApplication.shared.applicationState {
        case .active: return "active"
        case .inactive: return "inactive"
        case .background: return "background"
        @unknown default: return "unknown"
        }
        #endif
    }

    /// The boppin app's own open call, as the app in front or from the background.
    @MainActor static func open(_ url: URL) async -> String {
        #if PROTO_WIDGET
        return "not asked: the control extension has no UIApplication"
        #else
        let opened = await UIApplication.shared.open(url)
        return "\(opened)"
        #endif
    }
}

/// Runs in the background and hands iOS an `OpenURLIntent` for a link that isn't the boppin app's.
struct ProtoOpenURLIntent: AppIntent {
    static let title: LocalizedStringResource = "Proto open link"
    static let supportedModes: IntentModes = .background

    func perform() async throws -> some IntentResult & OpensIntent {
        let mode = await ProtoNotes.mode()
        let target = ProtoNotes.target(for: mode)
        await ProtoNotes.say("ProtoOpenURLIntent", "returns an OpenURLIntent", ["target": target.absoluteString, "state": await ProtoApp.state()])
        return .result(opensIntent: OpenURLIntent(target))
    }
}

/// Runs in the background and comes forward only when it must: then reads the clipboard and opens the link itself.
struct ProtoDynamicIntent: AppIntent {
    static let title: LocalizedStringResource = "Proto come forward"
    static let supportedModes: IntentModes = [.background, .foreground(.dynamic)]

    func perform() async throws -> some IntentResult {
        let who = "ProtoDynamicIntent"
        let mode = await ProtoNotes.mode()
        let target = ProtoNotes.target(for: mode)
        let can = systemContext.currentMode.canContinueInForeground
        await ProtoNotes.say(who, "perform starts", ["canContinueInForeground": "\(can)", "state": await ProtoApp.state()])
        if mode.contains("stay") {
            await ProtoNotes.say(who, "stays in the background and ends")
            return .result()
        }
        do {
            try await continueInForeground(alwaysConfirm: mode.contains("confirm"))
            await ProtoNotes.say(who, "continueInForeground returned", ["state": await ProtoApp.state()])
        } catch {
            await ProtoNotes.say(who, "continueInForeground threw", ["error": "\(error)", "state": await ProtoApp.state()])
            return .result()
        }
        if mode.contains("read") {
            await ProtoNotes.say(who, "clipboard probed", ["probe": await ProtoApp.probeClipboard()])
            await ProtoNotes.say(who, "clipboard read", ["read": await ProtoApp.readClipboard()])
        }
        await ProtoNotes.say(who, "asks UIApplication to open", ["target": target.absoluteString, "state": await ProtoApp.state()])
        await ProtoNotes.say(who, "UIApplication answered", ["opened": await ProtoApp.open(target)])
        return .result()
    }
}

/// Stays in the background and tries there what Apple says can't be done: the clipboard and the open call.
struct ProtoBackgroundIntent: AppIntent {
    static let title: LocalizedStringResource = "Proto in the background"
    static let supportedModes: IntentModes = .background

    func perform() async throws -> some IntentResult {
        let who = "ProtoBackgroundIntent"
        let mode = await ProtoNotes.mode()
        let target = ProtoNotes.target(for: mode)
        await ProtoNotes.say(who, "perform starts", ["state": await ProtoApp.state()])
        await ProtoNotes.say(who, "clipboard probed", ["probe": await ProtoApp.probeClipboard()])
        await ProtoNotes.say(who, "clipboard read", ["read": await ProtoApp.readClipboard()])
        await ProtoNotes.say(who, "asks UIApplication to open", ["target": target.absoluteString])
        await ProtoNotes.say(who, "UIApplication answered", ["opened": await ProtoApp.open(target)])
        return .result()
    }
}

/// The step a person's own shortcut runs between Get Clipboard and Open URLs: a music app's song link in, the link
/// for the Saved music app out. The prototype asks no Worker: the link says where it goes, after `#to=`.
struct ProtoSendOnIntent: AppIntent {
    static let title: LocalizedStringResource = "Proto find in my music app"
    static let supportedModes: IntentModes = .background

    @Parameter(title: "Link", inputConnectionBehavior: .connectToPreviousIntentResult)
    var link: String

    func perform() async throws -> some IntentResult & ReturnsValue<URL> {
        let mode = await ProtoNotes.mode()
        var target = ProtoNotes.target(for: mode)
        if let named = link.components(separatedBy: "#to=").dropFirst().first?.removingPercentEncoding, let url = URL(string: named) {
            target = url
        }
        await ProtoNotes.say("ProtoSendOnIntent", "returns the link for the Saved music app", ["given": link, "target": target.absoluteString, "state": await ProtoApp.state()])
        return .result(value: target)
    }
}
