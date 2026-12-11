import XCTest

extension XCUIElement {
    /// Whether the element is there within `timeout`, looking every 0.2 s at first and each pause half as long
    /// again, up to 2 s. In place of `waitForExistence`, which looks once a second: over a Screens run's two
    /// passes that took 2 of 17 minutes on GitHub's runners (11 Dec 2026). What drives Safari
    /// (`UITests/ShareFromSafari.swift`) keeps `waitForExistence`: no run measured it with this. So does
    /// `waitForAnswer` (`UITests/PasteWaits.swift`), which the live test reads too.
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
