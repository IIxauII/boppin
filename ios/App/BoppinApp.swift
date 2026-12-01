import BoppinKit
import SwiftUI

@main
struct BoppinApp: App {
    var body: some Scene {
        WindowGroup { Text(ShortLink(id: "abc").url.absoluteString) }
    }
}
