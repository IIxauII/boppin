import XCTest

@MainActor enum AccessibilityAudit {
    /// Labels and contrast, as #53 asks, and Dynamic Type and clipped text, so a person at the largest text size
    /// can read every word. Named as `falseAlarms` writes them, for the failure messages.
    static let checks: [(check: XCUIAccessibilityAuditType, name: String)] = [
        (.sufficientElementDescription, ".sufficientElementDescription"),
        (.contrast, ".contrast"),
        (.dynamicType, ".dynamicType"),
        (.textClipped, ".textClipped"),
    ]

    /// The one check whose answer the device decides, which iOS Devices runs alone (`AUDIT=CLIPPED_TEXT`). Colours
    /// and fonts are every device's the same, and Screens checks them. With all four checks, the small iPhone and
    /// the iPad raised false alarms only (run 48630024567): on the iPad the contrast check failed black text on
    /// white on most screens, in the compatibility mode's window, and on both the Dynamic Type check flagged the
    /// texts lowest on a screen, such as the Bop page's footer, and none above them in the same font.
    static let clippedText: XCUIAccessibilityAuditType = .textClipped

    /// Known false alarms. One goes in only with the run that showed it, and its reason says why a person using
    /// large text or VoiceOver is not let down.
    static let falseAlarms: [FalseAlarm] = [
        FalseAlarm(
            check: .textClipped,
            element: "paste-box",
            why: """
                The Paste box is one line, as a link field is: a pasted link longer than the box scrolls in it, and \
                VoiceOver reads it whole. The audit flags any one-line text field; the placeholder fits at the \
                largest text size.
                """
        ),
        FalseAlarm(
            check: .sufficientElementDescription,
            element: "TUIPredictionViewCell",
            why: "The system keyboard's prediction bar, not boppin's: its cells are empty until it has a word to offer."
        ),
        FalseAlarm(
            check: .contrast,
            element: "suggestion",
            why: """
                The Suggestions in view pass. Those scrolled out of view under the panel's edge are read through what \
                covers them; they pass once scrolled into view, in the same colours.
                """,
            onlyOutOfView: true
        ),
        FalseAlarm(
            check: .contrast,
            element: "SwiftUI.AccessibilityNode",
            why: """
                An issue the audit ties to no element, seen at the end of More apps at the largest text size: no text, \
                as every text on the Bop page has an element and is still checked. Under the back button's glass \
                there sits a music app's mark, hidden from VoiceOver and a logo, which contrast rules leave out.
                """,
            onlyAtLargestText: true
        ),
        FalseAlarm(
            check: .contrast,
            element: "Spotify",
            why: """
                The issue above, tied to a label once How to share joined the Bop page's footer (#111) and moved where \
                More apps ends at the largest text size: "Contrast failed for SwiftUI.AccessibilityNode", with no \
                Spotify text in view. Spotify's row in view at the largest text size passes, on the other Bop pages.
                """,
            onlyAtLargestText: true
        ),
        FalseAlarm(
            check: .contrast,
            element: "How to share",
            why: """
                Slide 1's title, scrolled up under the status bar so the words under the picture show above Next at \
                the largest text size (run 48889204250). The same pass audits it in view at the top of the slide, \
                where it passes; the slide has no navigation bar for `isUnderTheBar` to measure.
                """,
            onlyAtLargestText: true
        ),
        FalseAlarm(
            check: .contrast,
            element: "Don't see boppin? Tap More.",
            why: """
                Slide 1's last words, below the fold at the largest text size, under the bar that holds Next: the audit \
                reads the bar over them where they are hidden (run 49673970690). Scrolled into view above Next, \
                the same pass audits them, and they pass.
                """,
            onlyAtLargestText: true,
            onlyOutOfView: true
        ),
    ]

    /// Text scrolled under the navigation bar, as at the end of a long Bop page: its colours pass, but the audit
    /// reads the bar's scroll edge blur over it, whatever the element. A person sees it whole on scrolling back. Below
    /// the bar's edge, only on a page scrolled under it, so text at rest below the bar is still audited.
    static func isUnderTheBar(_ issue: XCUIAccessibilityAuditIssue, in app: XCUIApplication) -> Bool {
        guard issue.auditType == .contrast, let element = issue.element, let edge = barsEdge(in: app) else {
            return false
        }
        if element.frame.minY < edge { return true }
        return element.frame.minY < edge + scrollEdgeFade && isScrolledUnderTheBar(app, edge: edge)
    }

    /// Where the navigation bar ends, or on iOS 26, whose bar may show only its floating back button, where that ends.
    static func barsEdge(in app: XCUIApplication) -> CGFloat? {
        let bar = app.navigationBars.firstMatch
        let back = app.buttons["BackButton"]
        let edges = [bar.exists ? bar.frame.maxY : nil, back.exists ? back.frame.maxY : nil].compactMap { $0 }
        return edges.max()
    }

    /// Whether the page's own text reaches above the bar's edge, scrolled under it.
    static func isScrolledUnderTheBar(_ app: XCUIApplication, edge: CGFloat) -> Bool {
        app.scrollViews.firstMatch.staticTexts.allElementsBoundByIndex.contains {
            $0.frame.minY < edge && $0.frame.maxY > 0
        }
    }

    /// How far below the navigation bar's edge iOS 26's scroll edge effect still fades what scrolled under it: the Bop
    /// page's album line failed 39 pt below the edge, the line 18 pt tall (runs 49702862341 and 49780465581).
    static let scrollEdgeFade: CGFloat = 60
}

/// An issue the audit reports that isn't one: the check, the element, and why. Matched by check and element, so
/// the same issue on another element still fails.
struct FalseAlarm {
    let check: XCUIAccessibilityAuditType
    /// The element's label or accessibility identifier, or for a system element with neither, the class the
    /// audit's description names.
    let element: String
    let why: String
    /// For an alarm the largest text size causes: at the default size the check still holds.
    var onlyAtLargestText = false
    /// For an alarm about what can't be seen, scrolled away or covered: a touch can't reach the element either,
    /// and on one in view the check still holds.
    var onlyOutOfView = false

    @MainActor func matches(_ issue: XCUIAccessibilityAuditIssue, largestText: Bool) -> Bool {
        guard issue.auditType == check, largestText || !onlyAtLargestText else { return false }
        if let found = issue.element, !(found.label.isEmpty && found.identifier.isEmpty) {
            guard found.label == element || found.identifier == element else { return false }
            return !onlyOutOfView || !found.isHittable
        }
        guard !onlyOutOfView else { return false }
        return issue.detailedDescription.contains(element)
    }
}

extension XCTestCase {
    /// Audits the screen `app` shows, failing the test once per issue that isn't a known false alarm, naming the
    /// check and the element `falseAlarms` would list it by. Every check, or `only` the ones named.
    @MainActor func audit(
        _ app: XCUIApplication, screen: String, largestText: Bool, only: XCUIAccessibilityAuditType? = nil
    ) {
        let checks = only ?? XCUIAccessibilityAuditType(AccessibilityAudit.checks.map(\.check))
        // The paper grain steps aside for the audit, the picture already taken, and comes back for the next one.
        grain(stepsAside: true)
        defer { grain(stepsAside: false) }
        // Tried twice: on a simulator just booted the audit now and then "failed to complete in time", and every
        // job of a Screens run starts on one.
        for attempt in 1...2 {
            do {
                try app.performAccessibilityAudit(for: checks) { issue in
                    if AccessibilityAudit.falseAlarms.contains(where: { $0.matches(issue, largestText: largestText) })
                        || AccessibilityAudit.isUnderTheBar(issue, in: app)
                    {
                        return true
                    }
                    let check =
                        AccessibilityAudit.checks.first { $0.check == issue.auditType }?.name
                        ?? "check \(issue.auditType.rawValue)"
                    let element =
                        issue.element.map { "label \"\($0.label)\", identifier \"\($0.identifier)\", at \($0.frame)" }
                        ?? "no element"
                    let edge = AccessibilityAudit.barsEdge(in: app).map { ", the bar's edge at \($0)" } ?? ", no bar"
                    XCTFail(
                        "\(screen): \(check) on \(element)\(edge): \(issue.compactDescription). \(issue.detailedDescription)"
                    )
                    return true
                }
                return
            } catch {
                if attempt == 2 {
                    XCTFail("\(screen): the accessibility audit didn't run: \(error)")
                }
            }
        }
    }

    /// Has the paper grain step aside in a Screens run's boppin app and Share entry, or come back, by the names
    /// `GrainForTheAudit` in BoppinKit's `PaperGrain.swift` listens for. Slept through, as a test asks nothing while
    /// the screen changes.
    @MainActor private func grain(stepsAside: Bool) {
        let name = stepsAside ? "de.boppin.screens.grain.step-aside" : "de.boppin.screens.grain.come-back"
        CFNotificationCenterPostNotification(
            CFNotificationCenterGetDarwinNotifyCenter(), CFNotificationName(name as CFString), nil, nil, true)
        Thread.sleep(forTimeInterval: 1)
    }
}
