import XCTest

extension XCTestCase {
    /// A paste's wait gives up at 10 s, and the first request from a simulator just booted has taken longer on GitHub's
    /// runners, so this taps Try again.
    @MainActor func waitForAnswer(_ answer: XCUIElement, in app: XCUIApplication, timeout: TimeInterval) -> Bool {
        let tryAgain = app.buttons.matching(NSPredicate(format: "label IN %@", ["Try again", "Noch mal versuchen"]))
            .firstMatch
        let end = Date.now.addingTimeInterval(timeout)
        while Date.now < end {
            if answer.waitForExistence(timeout: 2) { return true }
            if tryAgain.exists { tryAgain.tap() }
        }
        return answer.exists
    }
}
