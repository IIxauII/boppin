import SwiftUI
import UIKit
import XCTest

@MainActor final class SnapshotHost {
    enum Theme: String, CaseIterable {
        case light
        case dark

        var style: UIUserInterfaceStyle {
            self == .dark ? .dark : .light
        }

        var colorScheme: ColorScheme {
            self == .dark ? .dark : .light
        }
    }

    enum Language: String {
        case english = "en"
        case german = "de"

        var locale: Locale {
            Locale(identifier: self == .english ? "en_US" : "de_DE")
        }
    }

    enum Scroll {
        case none
        case bottom
    }

    enum Destination {
        case screens
        case lookedAt

        var envKey: String {
            self == .screens ? "SCREENS_DIR" : "LOOKED_AT_DIR"
        }
    }

    private let window: UIWindow
    private(set) var recordedScreens: Set<String> = []
    private(set) var recordedLookedAt: Set<String> = []

    private static let pngSignature: [UInt8] = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]

    init() {
        let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
        if let scene {
            window = UIWindow(windowScene: scene)
            window.frame = scene.coordinateSpace.bounds
        } else {
            window = UIWindow(frame: CGRect(x: 0, y: 0, width: 402, height: 874))
        }
        window.windowLevel = .normal + 1
        window.isHidden = false
        window.makeKeyAndVisible()
    }

    func tearDown() {
        window.rootViewController = nil
        window.isHidden = true
    }

    func capture<Content: View>(
        _ screen: String,
        into destination: Destination = .screens,
        theme: Theme = .light,
        language: Language = .english,
        largestText: Bool = false,
        scroll: Scroll = .none,
        afterLayout: (@MainActor () async -> Void)? = nil,
        file: StaticString = #filePath,
        line: UInt = #line,
        @ViewBuilder content: () -> Content
    ) async throws {
        let name = "ios-\(screen)\(largestText ? "-largest-text" : "")-\(theme.rawValue)"
        switch destination {
        case .screens:
            XCTAssertTrue(recordedScreens.insert(name).inserted, "duplicate snapshot \(name)", file: file, line: line)
        case .lookedAt:
            XCTAssertTrue(recordedLookedAt.insert(name).inserted, "duplicate snapshot \(name)", file: file, line: line)
        }

        let category: UIContentSizeCategory = largestText ? .accessibilityExtraExtraExtraLarge : .large
        let dynamicType: DynamicTypeSize = largestText ? .accessibility5 : .large
        window.overrideUserInterfaceStyle = theme.style
        window.traitOverrides.preferredContentSizeCategory = category

        let hosted = content()
            .environment(\.locale, language.locale)
            .environment(\.colorScheme, theme.colorScheme)
            .environment(\.dynamicTypeSize, dynamicType)
            .transaction { $0.disablesAnimations = true }

        let controller = UIHostingController(rootView: hosted)
        controller.overrideUserInterfaceStyle = theme.style
        controller.traitOverrides.preferredContentSizeCategory = category
        window.rootViewController = controller
        defer { window.rootViewController = nil }

        try await settle()
        if let afterLayout {
            await afterLayout()
            try await settle()
        }
        hideScrollIndicators(in: window)
        if scroll == .bottom {
            try await scrollToBottom(in: window)
            hideScrollIndicators(in: window)
        }

        let format = UIGraphicsImageRendererFormat()
        format.scale = window.screen.scale
        format.opaque = true
        // tools/compare/png.ts reads 8-bit PNGs; `.automatic` emits 16-bit PNGs on wide-colour screens.
        format.preferredRange = .standard
        let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
            window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
        }
        guard let png = image.pngData(), png.count > 24,
            Array(png.prefix(Self.pngSignature.count)) == Self.pngSignature
        else {
            XCTFail("couldn't encode PNG for \(name)", file: file, line: line)
            return
        }
        XCTAssertEqual(png[24], 8, "PNG for \(name) is not 8-bit", file: file, line: line)

        if let folder = ProcessInfo.processInfo.environment[destination.envKey] {
            let directory = URL(fileURLWithPath: folder)
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            let output = directory.appendingPathComponent("\(name).png")
            try png.write(to: output)
        }
    }

    private func settle() async throws {
        window.setNeedsLayout()
        window.layoutIfNeeded()
        CATransaction.flush()
        try await Task.sleep(for: .milliseconds(80))
        window.setNeedsLayout()
        window.layoutIfNeeded()
        CATransaction.flush()
    }

    private func hideScrollIndicators(in root: UIView) {
        for scrollView in scrollViews(in: root) {
            scrollView.showsVerticalScrollIndicator = false
            scrollView.showsHorizontalScrollIndicator = false
        }
    }

    private func scrollToBottom(in root: UIView) async throws {
        // List (UICollectionView) refines estimated off-screen cell heights as it scrolls.
        for _ in 0..<6 {
            let candidates = scrollViews(in: root).filter { $0.contentSize.height > $0.bounds.height + 1 }
            guard let target = candidates.max(by: { $0.contentSize.height < $1.contentSize.height }) else { return }
            let minY = -target.adjustedContentInset.top
            let maxY = max(minY, target.contentSize.height - target.bounds.height + target.adjustedContentInset.bottom)
            if abs(target.contentOffset.y - maxY) < 1 { return }
            target.setContentOffset(CGPoint(x: target.contentOffset.x, y: maxY), animated: false)
            try await settle()
        }
    }

    private func scrollViews(in view: UIView) -> [UIScrollView] {
        var found: [UIScrollView] = []
        if let scrollView = view as? UIScrollView { found.append(scrollView) }
        for subview in view.subviews { found.append(contentsOf: scrollViews(in: subview)) }
        return found
    }
}
