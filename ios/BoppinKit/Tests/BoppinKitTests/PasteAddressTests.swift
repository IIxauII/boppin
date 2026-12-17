import BoppinKit
import Foundation
import Testing

// MARK: Written and read back

@Test(arguments: [
    "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=a1b2&utm_source=copy-link#t=0:42",
    "Listen to this: https://music.apple.com/de/album/x/1559885420?i=1559885421 🎶",
    "never gonna give you up",
    "Herbert Grönemeyer – Männer 🎸🇩🇪",
    "a+b=c 100% / ; @ & ? # ~ ' \" \n second line",
    String(repeating: "a", count: PasteBoxRules.longestPaste),
])
func whatWasSharedIsWrittenAndReadBackWhole(text: String) throws {
    let address = try #require(PasteAddress(text: text))
    let read = try #require(PasteAddress(address.url))
    #expect(read.text == text)
}

@Test func everyCharacterButLettersAndDigitsIsPercentEncoded() throws {
    let address = try #require(PasteAddress(text: "https://x.de/a?b=1&c=2#d ü"))
    #expect(address.url.absoluteString == "boppin://paste?text=https%3A%2F%2Fx%2Ede%2Fa%3Fb%3D1%26c%3D2%23d%20%C3%BC")
}

@Test func emptyBlankOrTooLongTextHasNoAddress() {
    #expect(PasteAddress(text: "") == nil)
    #expect(PasteAddress(text: " \n ") == nil)
    #expect(PasteAddress(text: String(repeating: "a", count: PasteBoxRules.longestPaste + 1)) == nil)
    // Counted as the Worker counts, in UTF-16: an emoji is two.
    #expect(PasteAddress(text: String(repeating: "🎶", count: PasteBoxRules.longestPaste / 2)) != nil)
    #expect(PasteAddress(text: String(repeating: "🎶", count: PasteBoxRules.longestPaste / 2 + 1)) == nil)
}

// MARK: Discarded

@Test(arguments: [
    "https://boppin.de/s/Ab3dE9xZ",
    "other://paste?text=hello",
    "boppin://search?text=hello",
    "boppin://paste/?text=hello",
    "boppin://paste/now?text=hello",
    "boppin:paste?text=hello",
    "boppin://paste",
    "boppin://paste?",
    "boppin://paste?text",
    "boppin://paste?text=",
    "boppin://paste?text=%20%0A",
    "boppin://paste?words=hello",
    "boppin://paste?text=hello&text=again",
    "boppin://paste?text=hello&from=elsewhere",
    "boppin://paste?text=hello#more",
    "boppin://someone@paste?text=hello",
    "boppin://paste:8080?text=hello",
    "boppin://paste?text=\(String(repeating: "a", count: PasteBoxRules.longestPaste + 1))",
])
func anythingElseIsNoAddress(address: String) throws {
    #expect(PasteAddress(try #require(URL(string: address))) == nil)
}

@Test func theSchemeAndHostAreReadInAnyCase() throws {
    #expect(PasteAddress(try #require(URL(string: "BOPPIN://Paste?text=hello")))?.text == "hello")
}

@Test func aShortLinkInTheAddressIsNoClaimedLink() throws {
    let address = try #require(PasteAddress(text: "https://boppin.de/s/Ab3dE9xZ"))
    #expect(ClaimedLink(address.url) == nil)
    #expect(PasteAddress(address.url)?.text == "https://boppin.de/s/Ab3dE9xZ")
}

// MARK: Declared

@Test func theBoppinAppDeclaresTheScheme() throws {
    let file = Answers.libs.deletingLastPathComponent().appending(path: "ios/App/Info.plist")
    let info = try PropertyListSerialization.propertyList(from: Data(contentsOf: file), format: nil) as? [String: Any]
    let types = try #require(info?["CFBundleURLTypes"] as? [[String: Any]])
    #expect(types.flatMap { $0["CFBundleURLSchemes"] as? [String] ?? [] } == [PasteAddress.scheme])
}
