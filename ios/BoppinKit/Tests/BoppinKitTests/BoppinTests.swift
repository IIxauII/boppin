import Foundation
import Testing
import BoppinKit

@Test func theAPISeesTheIOSApp() {
    #expect(Boppin.userAgent == "boppin-ios")
}

@Test func theSiteIsBoppinDeOverHTTPS() {
    #expect(Boppin.site.scheme == "https")
    #expect(Boppin.site.host() == "boppin.de")
}
