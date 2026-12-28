#if canImport(UIKit)
import SwiftUI

public struct PaperGrain: View {
    public init() {}

    public var body: some View {
        Look.Colours.bg
            .overlay { Self.tiles }
            .accessibilityHidden(true)
    }

    public static var tiles: some View {
        GrainTiles()
    }

    /// The tile is in the app's asset catalog alone, so an extension (`PlugIns/<name>.appex`) reads it from there.
    fileprivate static var appBundle: Bundle {
        let main = Bundle.main
        guard main.bundleURL.pathExtension == "appex" else { return main }
        return Bundle(url: main.bundleURL.deletingLastPathComponent().deletingLastPathComponent()) ?? main
    }
}

private struct GrainTiles: View {
    var body: some View {
        #if DEBUG
        if !GrainForTheAudit.shared.stepsAside {
            Image(Look.Grain.imageName, bundle: PaperGrain.appBundle)
                .resizable(resizingMode: .tile)
                .accessibilityHidden(true)
        }
        #else
        Image(Look.Grain.imageName, bundle: PaperGrain.appBundle)
            .resizable(resizingMode: .tile)
            .accessibilityHidden(true)
        #endif
    }
}

#if DEBUG
/// Apple's contrast audit reads the grain's dots as the ground and fails black text whose colours pass on every dot
/// (iOS Screens run 49683170183).
@MainActor @Observable final class GrainForTheAudit {
    static let shared = GrainForTheAudit()
    /// `UITests/AccessibilityAudit.swift` repeats both names as literals.
    nonisolated static let stepAside = "de.boppin.screens.grain.step-aside"
    nonisolated static let comeBack = "de.boppin.screens.grain.come-back"

    private(set) var stepsAside = false

    private init() {
        guard BuildSettings.main.screensRun else { return }
        // Darwin notifications, not a launch argument, as the test signals the app and the Share entry while they run.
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

private func grainNotified(
    _: CFNotificationCenter?, _: UnsafeMutableRawPointer?, name: CFNotificationName?, _: UnsafeRawPointer?,
    _: CFDictionary?
) {
    let stepsAside = name.map { $0.rawValue as String } == GrainForTheAudit.stepAside
    Task { @MainActor in GrainForTheAudit.shared.set(stepsAside: stepsAside) }
}
#endif
#endif
