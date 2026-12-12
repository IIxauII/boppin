import XCTest

/// THROWAWAY for #314: scenes of a Claimed link's wait, landing and refusal, each filmed by
/// .github/workflows/prototype-film-claimed-link.yml while it runs. Nothing is asked of the app while it moves: each
/// scene launches the app and sleeps, but for Back, which taps the back button. The links are the stand-in's
/// (`../libs/bop/answers/`): HeldRead is held 8 s, NoAnswer drops the connection, AAAAAAAA is a missing bop.
final class FilmTests: XCTestCase {
    /// Opened warm: the first screen at rest, then 3 s in the link (`BOPPIN_OPENS_LATER`), the push, the record rising
    /// over it, the 8 s wait and the landing.
    @MainActor func testWarmLanding() {
        launch(opening: "HeldRead")
        Thread.sleep(forTimeInterval: 16)
    }

    /// The boppin app relaunched with the link, as iOS hands one over to an app that isn't running.
    @MainActor func testColdLanding() {
        let app = XCUIApplication()
        app.launch()
        Thread.sleep(forTimeInterval: 2)
        app.open(URL(string: "https://boppin.de/s/HeldRead")!)
        Thread.sleep(forTimeInterval: 14)
    }

    /// No connection at once: the screen closes while it still slides in.
    @MainActor func testRefusedAtOnce() {
        launch(opening: "NoAnswer")
        Thread.sleep(forTimeInterval: 8)
    }

    @MainActor func testMissingBop() {
        launch(opening: "AAAAAAAA")
        Thread.sleep(forTimeInterval: 8)
    }

    /// Back 2.5 s into the wait: the record flies back, with no note, and the bop that comes at 8 s is dropped.
    @MainActor func testBackDuringTheWait() {
        let app = launch(opening: "HeldRead")
        Thread.sleep(forTimeInterval: 5.5)
        app.navigationBars.buttons.firstMatch.tap()
        Thread.sleep(forTimeInterval: 9)
    }

    @MainActor @discardableResult private func launch(opening id: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchEnvironment["BOPPIN_OPENS_LATER"] = "https://boppin.de/s/\(id)"
        app.launch()
        return app
    }
}
