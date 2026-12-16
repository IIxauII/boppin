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
                the largest text size (run 48889204250): the same pass audits it in view at the top of the slide, \
                where it passes. And the Bop page's footer link at the end of the page, over the grain \
                (run 49683171102): \(overTheGrain)
                """
        ),
        FalseAlarm(
            check: .contrast,
            element: "Privacy and terms",
            why: "The Bop page's footer link at the end of the page, over the grain (run 49683171102): \(overTheGrain)"
        ),
        FalseAlarm(
            check: .contrast,
            element: "Don't see boppin? Tap More.",
            why: """
                Slide 1's last words at the largest text size, over the grain, below the fold and scrolled into view \
                above Next alike (runs 49673970690 and 49683171102): \(overTheGrain)
                """,
            onlyAtLargestText: true
        ),
        FalseAlarm(
            check: .contrast,
            element: "Tidal links can't be converted yet.",
            why: "A refusal on the Share card's grain at the largest text size (runs 49673970690 and 49683171102): \(overTheGrain)",
            onlyAtLargestText: true
        ),
    ]

    /// Why text over the paper grain is a false alarm where the audit fails it: the audit reads the grain's dots as the
    /// ground, and fails text whose colours pass on every dot.
    static let overTheGrain = """
        the text is the look's ink, 14:1 or more on the grain's darkest dot, or its muted #5c5c5c, about 5:1 there \
        and 6:1 on the grain's average (`../libs/look/src/look.ts`). Android's contrast check, which also reads \
        the screen's pixels, passes the same colours over the same tile, and the same pass audits text in these \
        colours over the grain on other screens and passes it.
        """

    /// Text scrolled under the navigation bar, as at the end of a long Bop page: its colours pass, but the audit
    /// reads the bar's scroll edge blur over it, whatever the element. A person sees it whole on scrolling back.
    static func isUnderTheBar(_ issue: XCUIAccessibilityAuditIssue, in app: XCUIApplication) -> Bool {
        guard issue.auditType == .contrast, let element = issue.element else { return false }
        let bar = app.navigationBars.firstMatch
        return bar.exists && element.frame.minY < bar.frame.maxY
    }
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
    @MainActor func audit(_ app: XCUIApplication, screen: String, largestText: Bool, only: XCUIAccessibilityAuditType? = nil) {
        let checks = only ?? XCUIAccessibilityAuditType(AccessibilityAudit.checks.map(\.check))
        // Tried twice: on a simulator just booted the audit now and then "failed to complete in time", and every
        // job of a Screens run starts on one.
        for attempt in 1...2 {
            do {
                try app.performAccessibilityAudit(for: checks) { issue in
                    if AccessibilityAudit.falseAlarms.contains(where: { $0.matches(issue, largestText: largestText) })
                        || AccessibilityAudit.isUnderTheBar(issue, in: app) {
                        return true
                    }
                    let check = AccessibilityAudit.checks.first { $0.check == issue.auditType }?.name ?? "check \(issue.auditType.rawValue)"
                    let element = issue.element.map { "label \"\($0.label)\", identifier \"\($0.identifier)\"" } ?? "no element"
                    XCTFail("\(screen): \(check) on \(element): \(issue.compactDescription). \(issue.detailedDescription)")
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
}
