import XCTest

/// The accessibility audit every captured screen passes in a Screens run.
@MainActor enum AccessibilityAudit {
    /// Labels and contrast, as #53 asks, and Dynamic Type and clipped text, so a person at the largest text size
    /// can read every word.
    static let checks: XCUIAccessibilityAuditType = [.sufficientElementDescription, .contrast, .dynamicType, .textClipped]

    /// Known false alarms. One goes in only with the run that showed it, and its reason says why a person using
    /// large text or VoiceOver is not let down.
    static let falseAlarms: [FalseAlarm] = []

    /// The check's name, as `falseAlarms` writes it.
    static func name(of check: XCUIAccessibilityAuditType) -> String {
        switch check {
        case .sufficientElementDescription: ".sufficientElementDescription"
        case .contrast: ".contrast"
        case .dynamicType: ".dynamicType"
        case .textClipped: ".textClipped"
        default: "check \(check.rawValue)"
        }
    }
}

/// An issue the audit reports that isn't one: the check, the element by its label (its identifier when it has
/// none), and why. Matched by check and element, so the same issue on another element still fails.
struct FalseAlarm {
    let check: XCUIAccessibilityAuditType
    let element: String
    let why: String
}

extension XCTestCase {
    /// Audits the screen `app` shows, failing the test once per issue that isn't a known false alarm, naming the
    /// check and the element `falseAlarms` would list it by.
    @MainActor func audit(_ app: XCUIApplication, screen: String) {
        do {
            try app.performAccessibilityAudit(for: AccessibilityAudit.checks) { issue in
                let element = issue.element.map { $0.label.isEmpty ? $0.identifier : $0.label } ?? ""
                if AccessibilityAudit.falseAlarms.contains(where: { $0.check == issue.auditType && $0.element == element }) {
                    return true
                }
                let check = AccessibilityAudit.name(of: issue.auditType)
                XCTFail("\(screen): \(check) on \"\(element)\": \(issue.compactDescription). \(issue.detailedDescription)")
                return true
            }
        } catch {
            XCTFail("\(screen): the accessibility audit didn't run: \(error)")
        }
    }
}
