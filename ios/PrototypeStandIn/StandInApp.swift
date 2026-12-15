import SafariServices
import SwiftUI

/// PROTOTYPE for #387, never merged: another app. It stands for the Saved music app, taking `standin-music://` as a
/// music app takes its own scheme, and for a chat app a song link is tapped in: launched with `STAND_IN_LINK`, it
/// shows that link to tap, which iOS opens in the app that takes it or in Safari, and a button that opens it in
/// Safari's sheet (`SFSafariViewController`), as some chat apps do.
@main
struct StandInApp: App {
    @State private var opened = "nothing yet"
    @State private var sheet: URL?
    private let link = ProcessInfo.processInfo.environment["STAND_IN_LINK"].flatMap(URL.init(string:))

    /// #405: several links at once, a line each, its name and its address apart by a space: a launch per link took 20 s.
    private let links: [Message] = (ProcessInfo.processInfo.environment["STAND_IN_LINKS"] ?? "").split(separator: "\n").compactMap { line in
        let parts = line.split(separator: " ", maxSplits: 1)
        guard parts.count == 2, let url = URL(string: String(parts[1])) else { return nil }
        return Message(name: String(parts[0]), url: url)
    }

    var body: some Scene {
        WindowGroup {
            VStack(spacing: 20) {
                Text("Stand-in music app")
                    .font(.largeTitle.bold())
                Text("Opened with:")
                Text(opened)
                    .font(.title3.monospaced())
                    .accessibilityIdentifier("stand-in-opened")
                ForEach(links, id: \.name) { item in
                    Link(item.name, destination: item.url)
                        .font(.title2.bold())
                        .accessibilityIdentifier(item.name)
                }
                if let link {
                    Text("A chat's message:")
                    Link("Tap the song link", destination: link)
                        .font(.title2.bold())
                        .accessibilityIdentifier("stand-in-link")
                    Button("Open in Safari's sheet") {
                        sheet = link
                    }
                    .font(.title2.bold())
                    .accessibilityIdentifier("stand-in-sheet")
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
            .fullScreenCover(item: $sheet) { url in
                SafariSheet(url: url)
                    .ignoresSafeArea()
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

private struct Message {
    let name: String
    let url: URL
}

extension URL: @retroactive Identifiable {
    public var id: String { absoluteString }
}

private struct SafariSheet: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> SFSafariViewController {
        SFSafariViewController(url: url)
    }

    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}
