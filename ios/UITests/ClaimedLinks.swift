import XCTest

extension XCTestCase {
    /// Opens a Claimed link as a Receiver's tap does: through the real association first, and if Safari takes it, by
    /// handing it to the boppin app directly, which the test's activities then name.
    @MainActor func openClaimedLink(_ url: URL, in app: XCUIApplication) {
        XCUIDevice.shared.system.open(url)
        if app.wait(for: .runningForeground, timeout: 15) { return }
        XCTContext.runActivity(named: "The association didn't open \(url) in the boppin app: handing it to the app directly") { _ in
            XCUIApplication.safari.terminate()
            app.open(url)
        }
    }
}
