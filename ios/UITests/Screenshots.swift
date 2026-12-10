import UIKit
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

    /// Whether the screen is drawn dark: the lightest of boppin's dark screens has a mean lightness of 0.14 and the
    /// darkest of its light ones 0.73, so the half between them tells the two apart, mid-fade aside.
    @MainActor func screenIsDark() -> Bool {
        lightness(of: XCUIScreen.main.screenshot()) < 0.5
    }

    /// Waits up to 10 s for the screen to be drawn dark, or light: the simulator's appearance reaches the app a
    /// moment after it is set, and the screen then fades over. `settledScreen` waits out the rest of the fade.
    @MainActor func screenTurns(dark: Bool) -> Bool {
        let deadline = Date.now.addingTimeInterval(10)
        while Date.now < deadline {
            if screenIsDark() == dark { return true }
            Thread.sleep(forTimeInterval: 0.1)
        }
        return screenIsDark() == dark
    }

    /// Waits for the screen to stop changing, as before a picture of it.
    @MainActor func waitForScreenToSettle() {
        _ = settledScreen()
    }

    /// The mean of the picture's red, green and blue, from 0 for black to 1 for white, read from a copy drawn 32
    /// pixels wide and high.
    @MainActor private func lightness(of shot: XCUIScreenshot) -> Double {
        let side = 32
        guard let image = shot.image.cgImage,
              let small = CGContext(
                data: nil, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4,
                space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
              ) else { return 1 }
        small.interpolationQuality = .high
        small.draw(image, in: CGRect(x: 0, y: 0, width: side, height: side))
        guard let bytes = small.data else { return 1 }
        var sum = 0
        for pixel in 0..<(side * side) {
            for channel in 0..<3 {
                sum += Int(bytes.load(fromByteOffset: pixel * 4 + channel, as: UInt8.self))
            }
        }
        return Double(sum) / Double(side * side * 3 * 255)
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
