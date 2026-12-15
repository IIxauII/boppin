#if canImport(UIKit)
import SwiftUI

/// boppin.de's paper grain: the screen's ground with the grain's tile repeated over it, behind each screen of the boppin
/// app and the Share card. The tile is drawn at its size in points, `Look.Grain.tile`.
public struct PaperGrain: View {
    public init() {}

    public var body: some View {
        Look.Colours.bg
            .overlay { Self.tiles }
            .accessibilityHidden(true)
    }

    /// The grain alone, over a ground of the view's own: the Paste box's, the Share card's.
    public static var tiles: some View {
        Image(Look.Grain.imageName, bundle: appBundle)
            .resizable(resizingMode: .tile)
            .accessibilityHidden(true)
    }

    /// The boppin app's bundle, also from an extension inside it (`PlugIns/<name>.appex`): the tile is in the app's
    /// asset catalog alone, and the Share entry and Share boppin link show the Share card too.
    private static var appBundle: Bundle {
        let main = Bundle.main
        guard main.bundleURL.pathExtension == "appex" else { return main }
        return Bundle(url: main.bundleURL.deletingLastPathComponent().deletingLastPathComponent()) ?? main
    }
}
#endif
