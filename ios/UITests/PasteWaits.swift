import XCTest

extension XCTestCase {
    /// Waits up to `timeout` for `answer`, what a paste ends in, tapping Try again whenever the paste's wait gives up
    /// at 10 s, as a person would: the first request from a simulator just booted has taken over 10 s on GitHub's
    /// runners.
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
