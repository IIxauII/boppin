import SwiftUI

/// As tall as what it holds, or as the room it is given when that is less: then it scrolls, starting at its bottom,
/// next to the box, and dragging it puts the keyboard away.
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
        // It bounces even when all of it fits: a scroll view that can't move takes no drag, and the drag is what puts
        // the keyboard away.
        .scrollDismissesKeyboard(.immediately)
    }
}
