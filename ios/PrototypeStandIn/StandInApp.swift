import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// PROTOTYPE for #386, never merged: another app. It stands for the Saved music app, taking `standin-music://` as a
/// music app takes its own scheme, and for the app a link was copied in: launched with `STAND_IN_COPIES`, it copies
/// that link, so iOS's paste question names it.
@main
struct StandInApp: App {
    @State private var opened = "nothing yet"
    @State private var copied = ""

    var body: some Scene {
        WindowGroup {
            VStack(spacing: 20) {
                Text("Stand-in music app")
                    .font(.largeTitle.bold())
                Text("Opened with:")
                Text(opened)
                    .font(.title3.monospaced())
                    .accessibilityIdentifier("stand-in-opened")
                if !copied.isEmpty {
                    Text("Copied:")
                    Text(copied)
                        .font(.title3.monospaced())
                        .accessibilityIdentifier("stand-in-copied")
                }
            }
            .multilineTextAlignment(.center)
            .padding()
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color.green.opacity(0.35))
            .onOpenURL { url in
                opened = url.absoluteString
                say("opened", url.absoluteString)
            }
            .onAppear {
                guard let link = ProcessInfo.processInfo.environment["STAND_IN_COPIES"], copied.isEmpty else { return }
                // "plain …" copies the rest as a text alone; else as a link with its text, as a chat app copies a link.
                let board = UIPasteboard.general
                if link.hasPrefix("plain ") {
                    board.string = String(link.dropFirst("plain ".count))
                } else {
                    var item: [String: Any] = [UTType.utf8PlainText.identifier: link]
                    if let url = URL(string: link) {
                        item[UTType.url.identifier] = url
                    }
                    board.setItems([item])
                }
                copied = link
                say("copied", link)
                say("read its own copy back", "string=\(board.string ?? "nil") url=\(board.url?.absoluteString ?? "nil") types=\(board.types.joined(separator: ","))")
            }
        }
    }

    private func say(_ what: String, _ link: String) {
        var asked = URLComponents(string: "http://localhost:8788/note")!
        asked.queryItems = [
            URLQueryItem(name: "who", value: "stand-in music app"),
            URLQueryItem(name: "what", value: what),
            URLQueryItem(name: "link", value: link),
        ]
        guard let url = asked.url else { return }
        URLSession.shared.dataTask(with: url).resume()
    }
}
