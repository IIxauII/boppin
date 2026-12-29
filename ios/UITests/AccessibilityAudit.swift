import Synchronization
import XCTest

@MainActor enum AccessibilityAudit {
    static let checks: [(check: XCUIAccessibilityAuditType, name: String)] = [
        (.sufficientElementDescription, ".sufficientElementDescription"),
        (.contrast, ".contrast"),
        (.dynamicType, ".dynamicType"),
        (.textClipped, ".textClipped"),
    ]

    /// iOS Devices runs this check alone, as on the small iPhone and the iPad the contrast and Dynamic Type checks
    /// raised only false alarms (run 48630024567).
    static let clippedText: XCUIAccessibilityAuditType = .textClipped

    /// One goes in only with the run that showed it, and a reason why a person using large text or VoiceOver is not let
    /// down.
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
            element: "Don't see boppin? Tap More.",
            why: """
                Slide 1's last words, below the fold at the largest text size, under the bar that holds Next: the audit \
                reads the bar over them where they are hidden (run 49673970690). Scrolled into view above Next, \
                the same pass audits them, and they pass.
                """,
            onlyAtLargestText: true,
            onlyOutOfView: true
        ),
        FalseAlarm(check: .dynamicType, element: "Version", why: versionGrows),
        FalseAlarm(check: .dynamicType, element: "0.0.0 (1)", why: versionGrows),
    ]

    private static let versionGrows = """
        Settings' last row does grow: "Version" is 20 pt tall at the default text size (run 51292710975) and 57 pt at the \
        largest (run 51304414331), and the audit fails it at both. The largest text size pass checks its height itself.
        """

    /// The audit reads the bar's scroll edge blur over text scrolled under it, and fails text whose colours pass.
    static func isUnderTheBar(_ issue: XCUIAccessibilityAuditIssue, in app: XCUIApplication) -> Bool {
        guard issue.auditType == .contrast, let element = issue.element, let edge = barsEdge(in: app) else {
            return false
        }
        if element.frame.minY < edge { return true }
        return element.frame.minY < edge + scrollEdgeFade && isScrolledUnderTheBar(app, edge: edge)
    }

    /// A page without a bar fades its scrolled text under the status bar.
    static func isUnderTheStatusBar(_ issue: XCUIAccessibilityAuditIssue, before texts: [XCUIElementSnapshot]) -> Bool {
        guard issue.auditType == .contrast, let label = issue.element?.label else { return false }
        let places = texts.filter { $0.label == label }
        return !places.isEmpty && places.allSatisfy { $0.frame.minY < scrollEdgeFade }
    }

    /// Read before the audit, which gives text it saw scrolled away the frame it has at the top of the page
    /// (runs 51487755420 and 51504435220).
    static func texts(in app: XCUIApplication) -> [XCUIElementSnapshot] {
        guard let page = try? app.snapshot() else { return [] }
        return texts(in: page)
    }

    private static func texts(in element: XCUIElementSnapshot) -> [XCUIElementSnapshot] {
        (element.elementType == .staticText ? [element] : []) + element.children.flatMap { texts(in: $0) }
    }

    /// On iOS 26 the bar may show only its floating back button.
    static func barsEdge(in app: XCUIApplication) -> CGFloat? {
        let bar = app.navigationBars.firstMatch
        let back = app.buttons["BackButton"]
        let edges = [bar.exists ? bar.frame.maxY : nil, back.exists ? back.frame.maxY : nil].compactMap { $0 }
        return edges.max()
    }

    static func isScrolledUnderTheBar(_ app: XCUIApplication, edge: CGFloat) -> Bool {
        app.scrollViews.firstMatch.staticTexts.allElementsBoundByIndex.contains {
            $0.frame.minY < edge && $0.frame.maxY > 0
        }
    }

    /// iOS 26's scroll edge effect also fades text below the bar's edge: the Bop page's album line, 18 pt tall,
    /// failed 39 pt below it (runs 49702862341 and 49780465581).
    static let scrollEdgeFade: CGFloat = 60
}

struct FalseAlarm {
    let check: XCUIAccessibilityAuditType
    let element: String
    let why: String
    var onlyAtLargestText = false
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
    @MainActor func audit(
        _ app: XCUIApplication, screen: String, largestText: Bool, only: XCUIAccessibilityAuditType? = nil
    ) {
        let checks = only ?? XCUIAccessibilityAuditType(AccessibilityAudit.checks.map(\.check))
        let texts = largestText ? AccessibilityAudit.texts(in: app) : []
        let hidesGrain = checks.contains(.contrast)
        if hidesGrain { grain(stepsAside: true, screen: screen) }
        defer { if hidesGrain { grain(stepsAside: false, screen: screen) } }
        // On a simulator just booted the audit now and then "failed to complete in time".
        for attempt in 1...2 {
            do {
                try app.performAccessibilityAudit(for: checks) { issue in
                    if AccessibilityAudit.falseAlarms.contains(where: { $0.matches(issue, largestText: largestText) })
                        || AccessibilityAudit.isUnderTheBar(issue, in: app)
                        || AccessibilityAudit.isUnderTheStatusBar(issue, before: texts)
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

    /// `GrainForTheAudit` in BoppinKit listens for and answers these names, repeated here as UI tests don't link it.
    @MainActor private func grain(stepsAside: Bool, screen: String) {
        let request = stepsAside ? "de.boppin.screens.grain.step-aside" : "de.boppin.screens.grain.come-back"
        let reply = stepsAside ? "de.boppin.screens.grain.stepped-aside" : "de.boppin.screens.grain.came-back"
        let waiter = GrainReply(
            description: "\(screen): paper grain \(stepsAside ? "stepped aside" : "came back")")
        let center = CFNotificationCenterGetDarwinNotifyCenter()
        let observer = Unmanaged.passUnretained(waiter).toOpaque()
        CFNotificationCenterAddObserver(center, observer, grainReplied, reply as CFString, nil, .deliverImmediately)
        defer {
            CFNotificationCenterRemoveObserver(center, observer, CFNotificationName(reply as CFString), nil)
        }
        CFNotificationCenterPostNotification(center, CFNotificationName(request as CFString), nil, nil, true)
        let result = XCTWaiter().wait(for: [waiter.expectation], timeout: 5)
        XCTAssertEqual(
            result, .completed, "\(screen): the paper grain didn't \(stepsAside ? "step aside" : "come back") in time")
    }
}

private final class GrainReply {
    let expectation: XCTestExpectation
    private let fulfilled = Mutex(false)

    init(description: String) {
        expectation = XCTestExpectation(description: description)
    }

    func arrive() {
        let first = fulfilled.withLock { done in
            guard !done else { return false }
            done = true
            return true
        }
        if first { expectation.fulfill() }
    }
}

private func grainReplied(
    _: CFNotificationCenter?, observer: UnsafeMutableRawPointer?, _: CFNotificationName?, _: UnsafeRawPointer?,
    _: CFDictionary?
) {
    guard let observer else { return }
    Unmanaged<GrainReply>.fromOpaque(observer).takeUnretainedValue().arrive()
}
