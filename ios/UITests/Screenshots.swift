import XCTest

extension XCTestCase {
    /// Takes the screen as `<name>.png`, attached to the test, and written to the folder the run names in the
    /// environment variable `folder` when it names one.
    @MainActor func keepScreen(_ name: String, in folder: String) {
        let shot = settledScreen()
        let attachment = XCTAttachment(screenshot: shot)
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
        if let path = ProcessInfo.processInfo.environment[folder] {
            let file = URL(fileURLWithPath: path).appendingPathComponent("\(name).png")
            XCTAssertNoThrow(try shot.pngRepresentation.write(to: file), "couldn't write \(file.path)")
        }
    }

    /// The screen once two screenshots a quarter second apart are the same, for up to 5 s, then the last one: an
    /// element XCTest found can still be sliding in, as the Bop page once was, taken with its back button not yet
    /// drawn and the screen's corners still rounded.
    @MainActor private func settledScreen() -> XCUIScreenshot {
        var shot = XCUIScreen.main.screenshot()
        let deadline = Date.now.addingTimeInterval(5)
        while Date.now < deadline {
            Thread.sleep(forTimeInterval: 0.25)
            let next = XCUIScreen.main.screenshot()
            if next.pngRepresentation == shot.pngRepresentation { return next }
            shot = next
        }
        return shot
    }
}
