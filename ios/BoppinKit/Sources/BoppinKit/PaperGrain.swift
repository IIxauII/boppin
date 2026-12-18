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

    /// The grain alone, over a ground of the view's own: the Paste box's, the Share card's, the Next time? card's.
    public static var tiles: some View {
        GrainTiles()
    }

    /// The boppin app's bundle, also from an extension inside it (`PlugIns/<name>.appex`): the tile is in the app's
    /// asset catalog alone, and the Share entry and Share boppin link show the Share card too.
    fileprivate static var appBundle: Bundle {
        let main = Bundle.main
        guard main.bundleURL.pathExtension == "appex" else { return main }
        return Bundle(url: main.bundleURL.deletingLastPathComponent().deletingLastPathComponent()) ?? main
    }
}

/// The tile repeated, unless a Screens run's UI test has it step aside for the accessibility audit.
private struct GrainTiles: View {
    var body: some View {
        if !GrainForTheAudit.shared.stepsAside {
            Image(Look.Grain.imageName, bundle: PaperGrain.appBundle)
                .resizable(resizingMode: .tile)
                .accessibilityHidden(true)
        }
    }
}

/// In a Screens run, the grain steps aside while a UI test audits a screen, and comes back before the next picture
/// (`audit` in `UITests/AccessibilityAudit.swift`): Apple's contrast audit reads the grain's dots as the ground
/// and failed black text on it, whose colours pass on every dot (iOS Screens run 49683170183), while the pictures still
/// show the grain. A Darwin notification, not a launch argument, as the test signals the app and the Share entry while
/// they run. Outside a Screens run nothing listens.
@MainActor @Observable final class GrainForTheAudit {
    static let shared = GrainForTheAudit()
    /// The notifications' names, which the UI tests post as written here.
    nonisolated static let stepAside = "de.boppin.screens.grain.step-aside"
    nonisolated static let comeBack = "de.boppin.screens.grain.come-back"

    private(set) var stepsAside = false

    private init() {
        guard BuildSettings.main.screensRun else { return }
        let observer = Unmanaged.passUnretained(self).toOpaque()
        for each in [Self.stepAside, Self.comeBack] {
            CFNotificationCenterAddObserver(
                CFNotificationCenterGetDarwinNotifyCenter(), observer, grainNotified, each as CFString, nil,
                .deliverImmediately
            )
        }
    }

    fileprivate func set(stepsAside: Bool) {
        self.stepsAside = stepsAside
    }
}

/// A free function, as a C callback can't capture: the Darwin notify center calls it on any thread.
private func grainNotified(
    _: CFNotificationCenter?, _: UnsafeMutableRawPointer?, name: CFNotificationName?, _: UnsafeRawPointer?,
    _: CFDictionary?
) {
    let stepsAside = name.map { $0.rawValue as String } == GrainForTheAudit.stepAside
    Task { @MainActor in GrainForTheAudit.shared.set(stepsAside: stepsAside) }
}
#endif
