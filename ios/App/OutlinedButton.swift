import BoppinKit
import SwiftUI

struct OutlinedButton: View {
    let label: LocalizedStringResource
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(label)
                .scaledFont(size: Look.Measures.tryAgainText, weight: .medium, relativeTo: .subheadline)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, Look.Measures.tryAgainPaddingHorizontal)
                .padding(.vertical, 8)
                .frame(minHeight: Look.Measures.tryAgain)
                .overlay(
                    RoundedRectangle(cornerRadius: Look.Measures.buttonRadius)
                        .strokeBorder(Look.Colours.tryAgainEdge, lineWidth: Look.Measures.tryAgainEdge)
                )
                .contentShape(RoundedRectangle(cornerRadius: Look.Measures.buttonRadius))
        }
        .foregroundStyle(Look.Colours.fg)
    }
}
