import XCTest

extension XCTestCase {
    @MainActor func keepScreen(_ name: String, in folder: String) {
        keep(settledScreen(), as: name, in: folder)
    }

    @MainActor func keep(_ shot: XCUIScreenshot, as name: String, in folder: String) {
        let attachment = XCTAttachment(screenshot: shot)
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
        if let path = ProcessInfo.processInfo.environment[folder] {
            let file = URL(fileURLWithPath: path).appendingPathComponent("\(name).png")
            XCTAssertNoThrow(try shot.pngRepresentation.write(to: file), "couldn't write \(file.path)")
        }
    }

    /// An element XCTest found can still be sliding in, so the screen is taken once two screenshots are the same.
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
