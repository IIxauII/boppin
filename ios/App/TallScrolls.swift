import SwiftUI

struct TallScrolls<Content: View>: View {
    @ViewBuilder let content: () -> Content
    @State private var height = 0.0

    var body: some View {
        ScrollView {
            content()
                .onGeometryChange(for: Double.self) {
                    $0.size.height
                } action: {
                    height = $0
                }
        }
        .frame(maxHeight: height)
        .defaultScrollAnchor(.bottom)
        // It bounces even when all of it fits: a scroll view that can't move takes no drag, so the keyboard would stay.
        .scrollDismissesKeyboard(.immediately)
    }
}
