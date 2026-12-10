import UIKit
import XCTest

/// THROWAWAY for #311, taken out before the PR merges: whether the keyboard's safe area stays stuck with Reduce
/// Motion and Prefer Cross-Fade Transitions, reported on iOS 26. Runs only in
/// `../.github/workflows/ios-keyboard-reduce-motion.yml`, which turns both on.
final class KeyboardReduceMotionTests: XCTestCase {
    @MainActor func testThePasteBoxRidesTheKeyboardWithReduceMotionAndPreferCrossFadeTransitions() throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["REDUCE_MOTION_CHECK"] == "YES", "Run by the keyboard and Reduce Motion workflow only")
        print("CHECK Reduce Motion: \(UIAccessibility.isReduceMotionEnabled), Prefer Cross-Fade Transitions: \(UIAccessibility.prefersCrossFadeTransitions)")
        let app = XCUIApplication()
        app.launch()
        let box = app.textFields.firstMatch
        XCTAssertTrue(box.waitForExistence(timeout: 10), "no Paste box")
        Thread.sleep(forTimeInterval: 2)
        let rest = box.frame
        print("CHECK at rest: box \(rest), screen \(app.frame)")
        keepScreen("reduce-motion-0-rest", in: "SCREENS_DIR")

        for round in 1...3 {
            box.tap()
            let keyboard = app.keyboards.firstMatch
            XCTAssertTrue(keyboard.waitForExistence(timeout: 5), "round \(round): no keyboard")
            Thread.sleep(forTimeInterval: 2)
            print("CHECK round \(round), keyboard up: box \(box.frame), keyboard \(keyboard.frame)")
            keepScreen("reduce-motion-\(round)-keyboard-up", in: "SCREENS_DIR")
            XCTAssertLessThanOrEqual(box.frame.maxY, keyboard.frame.minY, "round \(round): the keyboard covers the Paste box")

            // Return on the empty box: the field lets the keyboard go, and the box says it is empty.
            box.typeText("\n")
            _ = keyboard.waitForNonExistence(timeout: 5)
            Thread.sleep(forTimeInterval: 2)
            print("CHECK round \(round), keyboard down (\(keyboard.exists ? "still up" : "gone")): box \(box.frame)")
            keepScreen("reduce-motion-\(round)-keyboard-down", in: "SCREENS_DIR")
            XCTAssertEqual(box.frame.minY, rest.minY, accuracy: 1, "round \(round): the Paste box didn't go back to its rest")
        }
    }
}
