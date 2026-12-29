import Foundation

#if canImport(Darwin)
import CoreFoundation
#endif
#if DEBUG
import Observation
import Synchronization
#endif
#if canImport(UIKit)
import QuartzCore
import SwiftUI
#endif

#if canImport(UIKit)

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

    #if DEBUG
    @MainActor public static func prepareForAudit() {
        _ = GrainForTheAudit.shared
    }
    #endif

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
/// Waits three display ticks so SwiftUI updates the view, Core Animation commits it, and the render server shows it.
@MainActor private final class FrameWait: NSObject {
    private var link: CADisplayLink?
    private var remaining: Int
    private let done: @MainActor () -> Void

    init(frames: Int = 3, done: @escaping @MainActor () -> Void) {
        self.remaining = frames
        self.done = done
        super.init()
        let link = CADisplayLink(target: self, selector: #selector(tick))
        self.link = link
        link.add(to: .main, forMode: .common)
    }

    func cancel() {
        link?.invalidate()
        link = nil
    }

    @objc private func tick() {
        remaining -= 1
        guard remaining <= 0 else { return }
        cancel()
        done()
    }
}
#endif
#endif

#if DEBUG
/// Apple's contrast audit reads the grain's dots as the ground and fails black text whose colours pass on every dot
/// (iOS Screens run 49683170183).
@MainActor @Observable final class GrainForTheAudit {
    static let shared: GrainForTheAudit = {
        let grain = GrainForTheAudit()
        #if canImport(Darwin)
        if BuildSettings.main.screensRun {
            grain.listenToDarwin()
        }
        #endif
        return grain
    }()

    /// `UITests/AccessibilityAudit.swift` repeats these names as literals.
    nonisolated static let stepAside = "de.boppin.screens.grain.step-aside"
    nonisolated static let comeBack = "de.boppin.screens.grain.come-back"
    nonisolated static let steppedAside = "de.boppin.screens.grain.stepped-aside"
    nonisolated static let cameBack = "de.boppin.screens.grain.came-back"

    private(set) var stepsAside = false
    @ObservationIgnored private let afterDraw: @MainActor (@escaping @MainActor () -> Void) -> @MainActor () -> Void
    @ObservationIgnored private let post: @Sendable (String) -> Void
    @ObservationIgnored private var pendingAck: (@MainActor () -> Void)?
    @ObservationIgnored private var generation = 0
    #if canImport(Darwin)
    @ObservationIgnored private var stopListening: (@Sendable () -> Void)?
    #endif

    init(
        afterDraw: @escaping @MainActor (@escaping @MainActor () -> Void) -> @MainActor () -> Void =
            GrainForTheAudit.afterFrames,
        post: @escaping @Sendable (String) -> Void = GrainForTheAudit.postDarwin
    ) {
        self.afterDraw = afterDraw
        self.post = post
    }

    func handle(_ name: String) {
        switch name {
        case Self.stepAside:
            apply(stepsAside: true)
        case Self.comeBack:
            apply(stepsAside: false)
        default:
            break
        }
    }

    private func apply(stepsAside: Bool) {
        pendingAck?()
        pendingAck = nil
        generation += 1
        let reply = stepsAside ? Self.steppedAside : Self.cameBack
        guard self.stepsAside != stepsAside else {
            post(reply)
            return
        }
        self.stepsAside = stepsAside
        let token = generation
        let post = self.post
        var finished = false
        let cancel = afterDraw { [weak self] in
            finished = true
            guard let self, self.generation == token else { return }
            self.pendingAck = nil
            post(reply)
        }
        if !finished {
            pendingAck = cancel
        }
    }

    private static func afterFrames(_ done: @escaping @MainActor () -> Void) -> @MainActor () -> Void {
        #if canImport(UIKit)
        let wait = FrameWait(done: done)
        return { wait.cancel() }
        #else
        done()
        return {}
        #endif
    }

    private nonisolated static func postDarwin(_ name: String) {
        #if canImport(Darwin)
        CFNotificationCenterPostNotification(
            CFNotificationCenterGetDarwinNotifyCenter(), CFNotificationName(name as CFString), nil, nil, true)
        #endif
    }

    #if canImport(Darwin)
    private func listenToDarwin() {
        // Darwin notifications, not a launch argument, as the test signals the app while a screen stays up.
        stopListening = observeDarwin(names: [Self.stepAside, Self.comeBack]) { [weak self] name in
            Task { @MainActor [weak self] in self?.handle(name) }
        }
    }
    #endif
}

#if canImport(Darwin)
private final class GrainObserver: Sendable {
    let handle: @Sendable (String) -> Void

    init(handle: @escaping @Sendable (String) -> Void) {
        self.handle = handle
    }
}

private func observeDarwin(names: [String], handle: @escaping @Sendable (String) -> Void) -> @Sendable () -> Void {
    let box = GrainObserver(handle: handle)
    let center = CFNotificationCenterGetDarwinNotifyCenter()
    let observer = Unmanaged.passRetained(box).toOpaque()
    for each in names {
        CFNotificationCenterAddObserver(center, observer, grainNotified, each as CFString, nil, .deliverImmediately)
    }
    let stopped = Mutex(false)
    let address = UInt(bitPattern: observer)
    return {
        let first = stopped.withLock { done in
            guard !done else { return false }
            done = true
            return true
        }
        guard first, let pointer = UnsafeMutableRawPointer(bitPattern: address) else { return }
        let center = CFNotificationCenterGetDarwinNotifyCenter()
        for each in names {
            CFNotificationCenterRemoveObserver(center, pointer, CFNotificationName(each as CFString), nil)
        }
        Unmanaged<GrainObserver>.fromOpaque(pointer).release()
    }
}

private func grainNotified(
    _: CFNotificationCenter?, observer: UnsafeMutableRawPointer?, name: CFNotificationName?, _: UnsafeRawPointer?,
    _: CFDictionary?
) {
    guard let observer, let name else { return }
    let box = Unmanaged<GrainObserver>.fromOpaque(observer).takeUnretainedValue()
    box.handle(name.rawValue as String)
}
#endif
#endif
