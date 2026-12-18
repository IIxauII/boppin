import XCTest

extension XCUIElement {
    /// `waitForExistence` looks only once a second, which took 2 of a Screens run's 17 minutes on GitHub's runners.
    @MainActor func appears(within timeout: TimeInterval) -> Bool {
        let deadline = Date.now.addingTimeInterval(timeout)
        var pause = 0.2
        while true {
            if exists { return true }
            let left = deadline.timeIntervalSinceNow
            if left <= 0 { return false }
            Thread.sleep(forTimeInterval: min(pause, left))
            pause = min(pause * 1.5, 2)
        }
    }
}
