import BoppinKit
import SwiftUI

@main
struct BoppinApp: App {
    @State private var paste = ""

    var body: some Scene {
        WindowGroup {
            VStack(spacing: 24) {
                Image("Wordmark")
                    .resizable()
                    .scaledToFit()
                    .frame(maxWidth: 220)
                    .foregroundStyle(.primary)
                    .accessibilityLabel(Boppin.name)
                    .accessibilityAddTraits(.isHeader)
                TextField(String(localized: Texts.pasteBoxPlaceholder), text: $paste)
                    .textFieldStyle(.roundedBorder)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
            }
            .padding()
        }
    }
}
