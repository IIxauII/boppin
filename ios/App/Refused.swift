import BoppinKit
import SwiftUI
import UIKit

/// Why a Claimed link's bop wasn't had, and Try again where that can help.
struct Refused: View {
    let said: String
    let canTryAgain: Bool
    let tryAgain: () -> Void

    var body: some View {
        Text(said)
            .scaledFont(size: 17, relativeTo: .body)
            .multilineTextAlignment(.center)
            .fixedSize(horizontal: false, vertical: true)
            .onAppear { AccessibilityNotification.Announcement(said).post() }
        if canTryAgain {
            Button(action: tryAgain) {
                Text(Texts.tryAgain)
                    .scaledFont(size: 15, weight: .medium, relativeTo: .subheadline)
                    .padding(.horizontal, 20)
                    .frame(minHeight: 48)
                    .foregroundStyle(Color(uiColor: .systemBackground))
                    .background(Color.primary, in: RoundedRectangle(cornerRadius: 12))
            }
        }
    }
}
