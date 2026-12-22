import XCTest

extension XCTestCase {
    /// Written by hand as `PasteAddress` in BoppinKit writes it: the UI tests don't link BoppinKit.
    @MainActor func handPasteAddress(_ text: String, to app: XCUIApplication) {
        let encoded = text.addingPercentEncoding(withAllowedCharacters: .asciiLettersAndDigits) ?? ""
        handAddress(URL(string: "boppin://paste?text=\(encoded)")!, to: app)
    }

    @MainActor func handMusicAppPickerAddress(to app: XCUIApplication) {
        handAddress(URL(string: "boppin://music-app")!, to: app)
    }

    /// `XCUIApplication.open` would relaunch the boppin app, where this leaves it showing what it showed.
    @MainActor func handAddress(_ address: URL, to app: XCUIApplication) {
        XCUIDevice.shared.system.open(address)
        let open = XCUIApplication.springboard.buttons["Open"]
        if open.appears(within: 3) {
            open.tap()
        }
        XCTAssertTrue(
            app.wait(for: .runningForeground, timeout: 15),
            "the boppin app didn't open \(address.scheme ?? "")://\(address.host() ?? "") handed to it")
    }
}

extension XCUIApplication {
    @MainActor static var springboard: XCUIApplication { XCUIApplication(bundleIdentifier: "com.apple.springboard") }
}

extension CharacterSet {
    fileprivate static let asciiLettersAndDigits = CharacterSet(
        charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")
}
