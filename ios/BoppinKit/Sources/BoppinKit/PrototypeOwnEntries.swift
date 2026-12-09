#if canImport(UIKit)
import LinkPresentation
import UIKit

/// PROTOTYPE for #244, never merged: does anything keep boppin's three entries out of the Second share sheet
/// without hiding another app's entry? The Share entry opens the Second share sheet in the way the shared address
/// names (`way=…`), and tells the run's helper (`../../../../tools/prototype-own-entries/helper.mjs`) what happened.
public enum OwnEntries {
    static let helper = "http://localhost:8788"
    /// Declared nowhere.
    public static let marker = "de.boppin.short-link"
    /// Declared in the boppin app's `Info.plist` as a kind of `public.url`.
    public static let declaredMarker = "de.boppin.declared-short-link"

    /// `plain` (the link alone, as on main), `excluded` (the three entries named in `excludedActivityTypes`),
    /// `marker` and `declared` (a marker type on the link's own item, in an items configuration), `provider` (the
    /// same item handed over as an activity item), or `second` (the marker as a second item).
    public static func way(in shared: String) -> String {
        guard let found = shared.range(of: "way=[a-z]+", options: .regularExpression) else { return "plain" }
        return String(shared[found].dropFirst(4))
    }

    /// Tells the helper something, in a Screens run alone. Sent on its own, never waited for.
    public static func tell(_ step: String, _ values: [String: String] = [:]) {
        guard BuildSettings.main.screensRun, var address = URLComponents(string: "\(helper)/mark") else { return }
        address.queryItems = values.map { URLQueryItem(name: $0.key, value: $0.value) } + [
            URLQueryItem(name: "step", value: step),
            URLQueryItem(name: "who", value: Bundle.main.bundleIdentifier ?? "unnamed"),
        ]
        guard let url = address.url else { return }
        URLSession.shared.dataTask(with: url).resume()
    }

    /// The bundle identifiers of boppin's three entries, from this extension's own.
    static var ownEntries: [String] {
        let app = (Bundle.main.bundleIdentifier ?? "boppin.share").split(separator: ".").dropLast().joined(separator: ".")
        return ["share", "sharelink", "openin"].map { "\(app).\($0)" }
    }

    @MainActor public static func secondShareSheet(for link: URL, way: String, named: String?) -> UIActivityViewController {
        switch way {
        case "marker", "declared", "item":
            // "item" holds the link as an item, as the sheet itself does for a URL among its activity items: an
            // entry's loadItem then gets a URL, where the object's own data is a property list.
            let one = way == "item" ? itemProvider(for: link) : provider(for: link, marker: way == "declared" ? declaredMarker : marker)
            let configuration = UIActivityItemsConfiguration(itemProviders: [one])
            configuration.metadataProvider = { key in
                key == .linkPresentationMetadata ? metadata(for: link, named: named) : nil
            }
            configuration.perItemMetadataProvider = { _, key in
                key == .linkPresentationMetadata ? metadata(for: link, named: named) : nil
            }
            return UIActivityViewController(activityItemsConfiguration: configuration)
        case "provider":
            return UIActivityViewController(activityItems: [provider(for: link, marker: marker)], applicationActivities: nil)
        case "second":
            return UIActivityViewController(activityItems: [LinkItem(link: link, named: named), MarkerItem()], applicationActivities: nil)
        default:
            let sheet = UIActivityViewController(activityItems: [LinkItem(link: link, named: named)], applicationActivities: nil)
            if way == "excluded" {
                sheet.excludedActivityTypes = ownEntries.map { UIActivity.ActivityType(rawValue: $0) }
            }
            return sheet
        }
    }

    /// One item with two types: the link as a URL, and the marker.
    static func provider(for link: URL, marker: String) -> NSItemProvider {
        let provider = NSItemProvider(object: link as NSURL)
        provider.registerDataRepresentation(forTypeIdentifier: marker, visibility: .all) { done in
            done(Data(link.absoluteString.utf8), nil)
            return nil
        }
        return provider
    }

    static func itemProvider(for link: URL) -> NSItemProvider {
        let provider = NSItemProvider(item: link as NSURL, typeIdentifier: "public.url")
        provider.registerDataRepresentation(forTypeIdentifier: declaredMarker, visibility: .all) { done in
            done(Data(link.absoluteString.utf8), nil)
            return nil
        }
        return provider
    }

    nonisolated static func metadata(for link: URL, named: String?) -> LPLinkMetadata {
        let metadata = LPLinkMetadata()
        metadata.originalURL = link
        metadata.url = link
        metadata.title = named
        return metadata
    }
}

/// The short link, with the song's name in the sheet's header.
private final class LinkItem: NSObject, UIActivityItemSource {
    let link: URL
    let named: String?

    init(link: URL, named: String?) {
        self.link = link
        self.named = named
    }

    func activityViewControllerPlaceholderItem(_ activityViewController: UIActivityViewController) -> Any {
        link
    }

    func activityViewController(_ activityViewController: UIActivityViewController, itemForActivityType activityType: UIActivity.ActivityType?) -> Any? {
        link
    }

    func activityViewControllerLinkMetadata(_ activityViewController: UIActivityViewController) -> LPLinkMetadata? {
        OwnEntries.metadata(for: link, named: named)
    }
}

/// The marker as an item of its own, as Nutrient published it in 2016: an empty object that only names its type.
private final class MarkerItem: NSObject, UIActivityItemSource {
    func activityViewControllerPlaceholderItem(_ activityViewController: UIActivityViewController) -> Any {
        NSObject()
    }

    func activityViewController(_ activityViewController: UIActivityViewController, itemForActivityType activityType: UIActivity.ActivityType?) -> Any? {
        NSObject()
    }

    func activityViewController(_ activityViewController: UIActivityViewController, dataTypeIdentifierForActivityType activityType: UIActivity.ActivityType?) -> String {
        OwnEntries.marker
    }
}
#endif
