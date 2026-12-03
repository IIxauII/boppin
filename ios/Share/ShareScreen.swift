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
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(.secondary)
            case .refused(let refusal):
                let said = Texts.says(refusal, withHint: false)
                Text(said)
                    .font(.system(size: 17))
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .onAppear { AccessibilityNotification.Announcement(said).post() }
            }
            Button(action: close) {
                Text(Texts.close)
                    .font(.system(size: 15, weight: .medium))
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
