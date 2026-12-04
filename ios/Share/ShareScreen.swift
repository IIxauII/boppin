import BoppinKit
import SwiftUI

/// What the Share entry shows under the Second share sheet: "bopping" while the bop is made, or why it wasn't,
/// with Close.
struct ShareScreen: View {
    let entry: ShareEntry
    let close: () -> Void

    var body: some View {
        VStack(spacing: 24) {
            switch entry.state {
            case .bopping, .handingOver:
                Text(Texts.pasteBoxBopping)
                    .scaledFont(size: 17, weight: .semibold, relativeTo: .body)
                    .foregroundStyle(.muted)
            case .refused(let refusal):
                let said = Texts.says(refusal, withHint: false)
                Text(said)
                    .scaledFont(size: 17, relativeTo: .body)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .onAppear { AccessibilityNotification.Announcement(said).post() }
            }
            Button(action: close) {
                Text(Texts.close)
                    .scaledFont(size: 15, weight: .medium, relativeTo: .subheadline)
                    .padding(.horizontal, 20)
                    .frame(minHeight: 48)
                    .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color.primary.opacity(0.28)))
            }
            .foregroundStyle(.primary)
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(uiColor: .systemBackground))
    }
}
