import SwiftUI

/// Another app, for the UI tests alone: a chat with the links a test launches it with, since Safari takes a page opened
/// from another app differently than one typed or tapped in Safari.
@main
struct StandInChatApp: App {
    private let links = (ProcessInfo.processInfo.environment["STAND_IN_LINKS"] ?? "").split(separator: " ")
        .compactMap { URL(string: String($0)) }

    var body: some Scene {
        WindowGroup {
            VStack(spacing: 40) {
                ForEach(Array(links.enumerated()), id: \.offset) { number, link in
                    Link("Song \(number + 1)", destination: link)
                }
            }
            .font(.title)
        }
    }
}
