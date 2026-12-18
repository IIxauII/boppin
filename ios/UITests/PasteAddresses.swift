import XCTest

extension XCTestCase {
    /// Hands the boppin app `boppin://paste?text=<text>`, the address Open in boppin opens, written here by hand as
    /// `PasteAddress` in BoppinKit writes it: the UI tests don't link BoppinKit.
    @MainActor func handPasteAddress(_ text: String, to app: XCUIApplication) {
        let encoded = text.addingPercentEncoding(withAllowedCharacters: .asciiLettersAndDigits) ?? ""
        handAddress(URL(string: "boppin://paste?text=\(encoded)")!, to: app)
    }

    /// Hands `address`, on the boppin app's own scheme, to the running boppin app through the system, as an
    /// extension's open does, with no Safari. Unlike `XCUIApplication.open`, which relaunches the boppin app, this
    /// leaves it showing what it showed. Where the system asks first whether to open the boppin app, the test says yes.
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
