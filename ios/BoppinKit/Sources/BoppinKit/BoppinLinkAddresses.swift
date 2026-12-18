// Written by `mise run //libs/bop:addresses` from libs/bop/src/boppin-link-addresses.ts: a change goes there.
// swift-format-ignore-file

/// What a boppin link address is made of (`../libs/bop/cases/boppin-link-addresses.json`).
enum BoppinLinkAddresses {
    static let host = "boppin.de"
    /// A bop page is at `/s/<share ID>`.
    static let bopPageFolder = "s"
    static let shareIDLength = 8
    /// The query items that give a bop page's address its meaning in the browser, once one of an item's values isn't empty.
    static let browserMeaning: Set<String> = ["music-app", "made", "show"]
}
