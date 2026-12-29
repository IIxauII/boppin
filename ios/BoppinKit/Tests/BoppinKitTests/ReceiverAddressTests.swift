import BoppinKit
import Foundation
import Testing

@Test func theTwoAddressesAreWrittenAndReadBack() throws {
    #expect(ReceiverAddress.musicAppPicker.url.absoluteString == "boppin://music-app")
    #expect(ReceiverAddress.bopPage(id: "Ab3dE9xZ").url.absoluteString == "boppin://bop?id=Ab3dE9xZ")
    for address in [ReceiverAddress.musicAppPicker, .bopPage(id: "Ab3dE9xZ")] {
        #expect(ReceiverAddress(address.url) == address)
    }
}

@Test func theirSchemeAndHostAreReadInAnyCaseAndAShareIDIsNot() throws {
    #expect(ReceiverAddress(try #require(URL(string: "BOPPIN://Music-App"))) == .musicAppPicker)
    #expect(ReceiverAddress(try #require(URL(string: "Boppin://BOP?id=Ab3dE9xZ"))) == .bopPage(id: "Ab3dE9xZ"))
}

@Test(arguments: [
    "https://boppin.de/s/Ab3dE9xZ",
    "other://music-app",
    "other://bop?id=Ab3dE9xZ",
    "boppin://elsewhere",
    "boppin:music-app",
    "boppin://music-app/",
    "boppin://music-app/deezer",
    "boppin://music-app?",
    "boppin://music-app?id=deezer",
    "boppin://music-app#deezer",
    "boppin://someone@music-app",
    "boppin://music-app:8080",
    "boppin://bop",
    "boppin://bop?",
    "boppin://bop?id",
    "boppin://bop?id=",
    "boppin://bop?id=Ab3dE9x",
    "boppin://bop?id=Ab3dE9xZZ",
    "boppin://bop?id=../../ab",
    "boppin://bop?id=Ab3dE9x%2F",
    "boppin://bop?id=%C3%84b3dE9xZ",
    "boppin://bop?ID=Ab3dE9xZ",
    "boppin://bop?id=Ab3dE9xZ&id=Ab3dE9xZ",
    "boppin://bop?id=Ab3dE9xZ&music-app=deezer",
    "boppin://bop?id=Ab3dE9xZ#more",
    "boppin://bop/Ab3dE9xZ",
    "boppin://bop/?id=Ab3dE9xZ",
    "boppin://someone@bop?id=Ab3dE9xZ",
    "boppin://bop:8080?id=Ab3dE9xZ",
    "boppin://bop?text=https%3A%2F%2Fopen.spotify.com%2Ftrack%2F1",
    "boppin://paste?text=hello",
])
func anythingElseIsNoAddressForAReceiver(address: String) throws {
    #expect(ReceiverAddress(try #require(URL(string: address))) == nil)
}

@Test func neitherIsAPasteOrAClaimedLinkAndAPasteAddressIsNeither() throws {
    for address in [ReceiverAddress.musicAppPicker, .bopPage(id: "Ab3dE9xZ")] {
        #expect(PasteAddress(address.url) == nil)
        #expect(ClaimedLink(address.url) == nil)
    }
    #expect(ReceiverAddress(try #require(PasteAddress(text: "https://boppin.de/s/Ab3dE9xZ")).url) == nil)
}

@Test(arguments: ["bad id", "a/b?c=1#d", "../admin", ""])
func aBopPageAddressEncodesSpecialCharactersWithoutCrashing(id: String) {
    let url = ReceiverAddress.bopPage(id: id).url
    #expect(url.scheme == "boppin")
    #expect(url.host() == "bop")
    #expect(ReceiverAddress(url) == nil)
}

@MainActor @Test func aBopPageOpenedByItsShareIDIsNeverAutoOpened() async throws {
    let link = ClaimedLink(neverAutoOpening: "Ab3dE9xZ")
    #expect(link.id == "Ab3dE9xZ")
    var opened: [URL] = []
    let opening = ClaimedLinkOpening(
        link, savedMusicApp: MusicApp(id: "deezer", name: "Deezer"),
        api: try Answers.api(answering: "bop/answers/saved/v1/bops/read/known-bop.json"),
        openMusicApp: { opened.append($0) })
    let box = PasteBox(makeBop: { _ in .refused(.noConnection) })
    await box.open(opening)
    #expect(opening.state.bopPage?.bop.id == "Ab3dE9xZ")
    #expect(opened.isEmpty)
    #expect(box.told == [.bopping])
    #expect(box.state == .received)
}
