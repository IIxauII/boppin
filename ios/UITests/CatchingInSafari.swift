import XCTest

/// What the screen shows of a stand-in song page, told by its colours alone: the page is green, boppin's record black on
/// white. Safari itself is asked nothing while the record turns.
enum SongPageShows {
    case thePage
    case theCover
    case neither

    init(_ shot: XCUIScreenshot) {
        let edge = shot.colour(atX: 0.04, y: 0.5)
        let vinyl = shot.colour(atX: 0.3, y: 0.5)
        if edge.green > 150, edge.red < 80, edge.blue < 130 {
            self = .thePage
        } else if min(edge.red, edge.green, edge.blue) > 240, max(vinyl.red, vinyl.green, vinyl.blue) < 90 {
            self = .theCover
        } else {
            self = .neither
        }
    }
}

extension XCUIScreenshot {
    fileprivate func colour(atX x: Double, y: Double) -> (red: UInt8, green: UInt8, blue: UInt8) {
        guard let picture = image.cgImage else { return (0, 0, 0) }
        var pixel: [UInt8] = [0, 0, 0, 0]
        let context = CGContext(
            data: &pixel, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4,
            space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
        let (width, height) = (CGFloat(picture.width), CGFloat(picture.height))
        // A context counts its y from the bottom.
        context?.draw(picture, in: CGRect(x: -width * x, y: 1 - height * (1 - y), width: width, height: height))
        return (pixel[0], pixel[1], pixel[2])
    }
}

extension XCTestCase {
    @MainActor private static var safariExtensionIsOn = false

    @MainActor func waitUntilTheSongPageShows(_ wanted: SongPageShows, within timeout: TimeInterval) -> XCUIScreenshot?
    {
        let deadline = Date.now.addingTimeInterval(timeout)
        while Date.now < deadline {
            let shot = XCUIScreen.main.screenshot()
            if SongPageShows(shot) == wanted { return shot }
            Thread.sleep(forTimeInterval: 0.2)
        }
        return nil
    }

    /// Safari takes a page another app opens as opened from outside, which one typed or tapped in Safari isn't.
    @MainActor func openInSafariFromAChat(_ page: URL) {
        let chat = XCUIApplication(bundleIdentifier: "boppin-stand-in-chat")
        chat.launchEnvironment["STAND_IN_LINKS"] = page.absoluteString
        chat.launch()
        let link = chat.descendants(matching: .any)["Song 1"].firstMatch
        XCTAssertTrue(link.waitForExistence(timeout: 20), "no link in the chat")
        link.tap()
    }

    /// The two steps a person takes: Allow Extension in Settings, then every website on a page in Safari.
    @MainActor func turnOnTheSafariExtension(allowingItOn page: URL) {
        guard !Self.safariExtensionIsOn else { return }
        allowTheExtensionInSettings()

        let safari = XCUIApplication.safari
        openInSafariFromAChat(page)
        XCTAssertTrue(safari.hasLaunched(within: 90), "the chat's link didn't open Safari")
        dismissSafarisFirstLaunch(in: safari)
        let menus = [safari.buttons["PageFormatMenuButton"], safari.buttons["MoreMenuButton"]]
        guard let menu = menus.first(where: { $0.waitForExistence(timeout: 10) }) else {
            return XCTFail("no page menu in Safari")
        }
        menu.tap()
        let extensionsItem = labelled("boppin", in: safari)
        XCTAssertTrue(extensionsItem.waitForExistence(timeout: 10), "boppin isn't in Safari's page menu")
        extensionsItem.tap()
        for answer in ["Always Allow…", "Always Allow on Every Website"] {
            let button = labelled(answer, in: safari)
            XCTAssertTrue(button.waitForExistence(timeout: 10), "Safari didn't offer \(answer)")
            button.tap()
        }
        Self.safariExtensionIsOn = true
        Thread.sleep(forTimeInterval: 2)
        safari.terminate()
    }

    /// The native part's first start took 15 s on a runner, past the cover's 10 s. It ends with Safari.
    @MainActor func letTheNativePartStart(on page: URL) {
        openInSafariFromAChat(page)
        Thread.sleep(forTimeInterval: 25)
    }

    @MainActor private func allowTheExtensionInSettings() {
        let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
        settings.terminate()
        settings.launch()
        defer { settings.terminate() }
        for row in ["Apps", "Safari", "Extensions", "boppin"] {
            let found = labelled(row, in: settings)
            // Under the search bar at the bottom a row counts as hittable, and the bar takes its tap.
            let clearOfTheSearchBar = settings.frame.height * 0.85
            for _ in 1...12 {
                if found.waitForExistence(timeout: 3), found.isHittable, found.frame.maxY < clearOfTheSearchBar {
                    break
                }
                settings.swipeUp()
            }
            XCTAssertTrue(found.exists, "no \(row) in Settings")
            // On a runner a tap on a row now and then opens nothing.
            for _ in 1...3 where found.exists {
                found.tap()
                if settings.navigationBars[row].waitForExistence(timeout: 10) { break }
            }
        }
        let allow = settings.switches.matching(NSPredicate(format: "label BEGINSWITH 'Allow Extension'")).firstMatch
        XCTAssertTrue(allow.waitForExistence(timeout: 10), "no Allow Extension in Settings")
        // The row is the switch too, and a tap in its middle now and then changes nothing.
        for right in [0.93, 0.9, 0.5] where allow.value as? String != "1" {
            allow.coordinate(withNormalizedOffset: CGVector(dx: right, dy: 0.5)).tap()
            Thread.sleep(forTimeInterval: 1.5)
        }
        XCTAssertEqual(allow.value as? String, "1", "Allow Extension didn't turn on")
    }

    @MainActor private func labelled(_ label: String, in app: XCUIApplication) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label ==[c] %@", label)).firstMatch
    }
}
