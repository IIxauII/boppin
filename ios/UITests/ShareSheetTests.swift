import XCTest

// Safari's share sheet -> boppin -> the second sheet, opened by the extension itself.
final class ShareSheetTests: XCTestCase {
    @MainActor private func shot(_ name: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }

    @MainActor func testShareFromSafari() throws {
        XCUIApplication().launch()
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        safari.launch()
        safari.open(URL(string: "https://example.com/")!)
        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 30))
        sleep(5)
        shot("1-safari")
        let shareLike = NSPredicate(format: "label CONTAINS[c] 'share' OR identifier CONTAINS[c] 'share'")
        let share = safari.buttons.matching(shareLike).firstMatch
        if !share.waitForExistence(timeout: 10) {
            print("SAFARI-TREE\n\(safari.debugDescription)")
            let more = safari.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'more' OR identifier CONTAINS[c] 'more'")).firstMatch
            if more.exists { more.tap() }
            shot("1b-more")
        }
        XCTAssertTrue(share.waitForExistence(timeout: 10), "no share button in Safari")
        share.tap()
        sleep(4)
        shot("2-first-sheet")
        print("SHEET-TREE\n\(safari.debugDescription)")
        let entry = safari.descendants(matching: .any).matching(NSPredicate(format: "label == 'boppin'")).firstMatch
        XCTAssertTrue(entry.waitForExistence(timeout: 10), "boppin not found in the first sheet")
        entry.tap()
        sleep(1)
        shot("3-waiting")
        print("WAITING-TREE\n\(safari.debugDescription)")
        sleep(6)
        shot("4-second-sheet")
        print("SECOND-TREE\n\(safari.debugDescription)")
        let link = safari.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'boppin.de'")).firstMatch
        XCTAssertTrue(link.exists || safari.cells["Copy"].exists, "no second sheet seen from Safari's tree")
    }
}
