import Foundation

/// PROTOTYPE for #235, never merged: what the two flows of Share boppin link tell the run's helper
/// (`../tools/prototype-share-flows/helper.mjs`), which keeps each step's time, and the wait both flows
/// make before asking for the bop when the shared text asks for one.
public enum Prototype {
    static let helper = "http://localhost:8788"

    /// Tells the helper that `step` happened at `at`, in a Screens run alone. Sent on its own, never waited for.
    public static func mark(_ step: String, at: Date = Date()) {
        guard BuildSettings.main.screensRun, var address = URLComponents(string: "\(helper)/mark") else { return }
        address.queryItems = [
            URLQueryItem(name: "step", value: step),
            URLQueryItem(name: "at", value: String(format: "%.3f", at.timeIntervalSince1970)),
            URLQueryItem(name: "pid", value: String(ProcessInfo.processInfo.processIdentifier)),
        ]
        guard let url = address.url else { return }
        URLSession.shared.dataTask(with: url).resume()
    }

    /// How long a shared text with `hold=<milliseconds>` in it asks both flows to wait before the bop is asked
    /// for: the stand-in answers at once, boppin.de doesn't.
    public static func hold(for shared: String) async {
        guard let asked = shared.range(of: #"hold=[0-9]+"#, options: .regularExpression),
              let milliseconds = Int(shared[asked].dropFirst(5)) else { return }
        try? await Task.sleep(for: .milliseconds(milliseconds))
    }

    /// The scheme of the address the app flow's action opens the boppin app with.
    public static let scheme = "boppin-prototype"

    /// PROTOTYPE for #254, way C: what the boppin app's Paste box is handed in a paste's place, the whole answer to
    /// the action's request, or the bop's share ID to read again.
    public static let handedBop = "boppin-prototype-bop:"
    public static let handedID = "boppin-prototype-id:"

    public static func openingLink(shared: String, loaded: Date, scheme: String = scheme, handing: [URLQueryItem] = []) -> URL? {
        var link = URLComponents()
        link.scheme = scheme
        link.host = "share"
        link.queryItems = [
            URLQueryItem(name: "text", value: shared),
            URLQueryItem(name: "loaded", value: String(format: "%.3f", loaded.timeIntervalSince1970)),
            URLQueryItem(name: "opened", value: String(format: "%.3f", Date().timeIntervalSince1970)),
        ] + handing
        return link.url
    }

    /// What an address `openingLink` made carries: the shared text, and the action's own two times.
    public struct Opened: Sendable {
        public let shared: String
        public let loaded: Date?
        public let opened: Date?
        /// Way C: the answer the action got for the bop, as JSON, or the bop's share ID alone.
        public let bop: String?
        public let id: String?
    }

    public static func opened(_ link: URL) -> Opened? {
        guard link.scheme == scheme, let items = URLComponents(url: link, resolvingAgainstBaseURL: false)?.queryItems,
              let shared = items.first(where: { $0.name == "text" })?.value else { return nil }
        return Opened(
            shared: shared,
            loaded: time("loaded", in: items),
            opened: time("opened", in: items),
            bop: items.first(where: { $0.name == "bop" })?.value,
            id: items.first(where: { $0.name == "id" })?.value
        )
    }

    private static func time(_ name: String, in items: [URLQueryItem]) -> Date? {
        guard let value = items.first(where: { $0.name == name })?.value, let seconds = Double(value) else { return nil }
        return Date(timeIntervalSince1970: seconds)
    }
}
