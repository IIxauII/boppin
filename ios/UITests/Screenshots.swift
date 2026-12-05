import XCTest

extension XCTestCase {
    /// Takes the screen as `<name>.png`, attached to the test, and written to the folder the run names in the
    /// environment variable `folder` when it names one.
    @MainActor func keepScreen(_ name: String, in folder: String) {
        let shot = XCUIScreen.main.screenshot()
        let attachment = XCTAttachment(screenshot: shot)
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
        if let path = ProcessInfo.processInfo.environment[folder] {
            let file = URL(fileURLWithPath: path).appendingPathComponent("\(name).png")
            XCTAssertNoThrow(try shot.pngRepresentation.write(to: file), "couldn't write \(file.path)")
        }
    }
}
