import BoppinKit
import SwiftUI

@main
struct BoppinApp: App {
    var body: some Scene {
        WindowGroup {
            Image("Wordmark")
                .resizable()
                .scaledToFit()
                .frame(maxWidth: 220)
                .foregroundStyle(.primary)
                .accessibilityLabel(Boppin.noSuchName)
                .accessibilityAddTraits(.isHeader)
        }
    }
}
