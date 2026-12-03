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
            element: "refusal",
            why: """
                The text's colours pass: at the accessibility text sizes the refusal runs under the keyboard, and the \
                audit reads the keyboard's glass over it. Left so by the owner's decision of 2026-12-03 (#116).
                """,
            onlyAtLargestText: true
        ),
        FalseAlarm(
            check: .contrast,
            element: "Spotify",
            why: """
                The text's colours pass: swiped to the end of More apps, the first row sits under the navigation \
                bar's scroll edge, and the audit reads the edge's blur over it. A person sees it whole on scrolling up.
                """,
            onScreen: "ios-bop-page-more-apps"
        ),
    ]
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
    /// For an alarm one screen causes, named as `capture` names it before its text size and theme: on any other
    /// screen the check still holds.
    var onScreen: String?

    @MainActor func matches(_ issue: XCUIAccessibilityAuditIssue, screen: String, largestText: Bool) -> Bool {
        guard issue.auditType == check, largestText || !onlyAtLargestText else { return false }
        if let onScreen, !screen.hasPrefix("\(onScreen)-") { return false }
        if let found = issue.element, !(found.label.isEmpty && found.identifier.isEmpty) {
            return found.label == element || found.identifier == element
        }
        return issue.detailedDescription.contains(element)
    }
}

extension XCTestCase {
    /// Audits the screen `app` shows, failing the test once per issue that isn't a known false alarm, naming the
    /// check and the element `falseAlarms` would list it by.
    @MainActor func audit(_ app: XCUIApplication, screen: String, largestText: Bool) {
        let checks = XCUIAccessibilityAuditType(AccessibilityAudit.checks.map(\.check))
        do {
            try app.performAccessibilityAudit(for: checks) { issue in
                if AccessibilityAudit.falseAlarms.contains(where: { $0.matches(issue, screen: screen, largestText: largestText) }) {
                    return true
                }
                let check = AccessibilityAudit.checks.first { $0.check == issue.auditType }?.name ?? "check \(issue.auditType.rawValue)"
                let element = issue.element.map { "label \"\($0.label)\", identifier \"\($0.identifier)\"" } ?? "no element"
                XCTFail("\(screen): \(check) on \(element): \(issue.compactDescription). \(issue.detailedDescription)")
                return true
            }
        } catch {
            XCTFail("\(screen): the accessibility audit didn't run: \(error)")
        }
    }
}
