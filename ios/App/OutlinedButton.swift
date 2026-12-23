import BoppinKit
import SwiftUI

struct OutlinedButton: View {
    let label: LocalizedStringResource
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(label)
                .scaledFont(size: Look.Measures.tryAgainText, weight: .medium, relativeTo: .subheadline)
                .padding(.horizontal, Look.Measures.tryAgainPaddingHorizontal)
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
