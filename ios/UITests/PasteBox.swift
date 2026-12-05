import XCTest

extension XCTestCase {
    /// Pastes what the clipboard holds into the boppin app's Paste box with the edit menu's Paste, as a person does,
    /// and gives back the box. The edit menu is the person's own act, so iOS asks no permission to paste, as it would
    /// for a paste the app or the test made by itself.
    @MainActor @discardableResult func pasteIntoThePasteBox(of app: XCUIApplication) -> XCUIElement {
        let box = app.textFields.firstMatch
        XCTAssertTrue(box.waitForExistence(timeout: 10), "no Paste box")
        box.tap()
        let pasteItem = app.menuItems["Paste"]
        // On a simulator just booted, a tap can land too late after the one before it to open the menu, so the tap is
        // tried again.
        for _ in 1...3 where !pasteItem.exists {
            box.tap()
            _ = pasteItem.waitForExistence(timeout: 5)
        }
        XCTAssertTrue(pasteItem.exists, "no edit menu with Paste on the Paste box")
        pasteItem.tap()
        return box
    }
}
