import BoppinKit
import SwiftUI

extension View {
    func watchesComingBack() -> some View {
        modifier(ComingBack())
    }
}

private struct ComingBack: ViewModifier {
    @Environment(FirstOpen.self) private var firstOpen
    @Environment(Catching.self) private var catching
    @Environment(\.scenePhase) private var scenePhase

    func body(content: Content) -> some View {
        content
            .onChange(of: scenePhase, initial: true) { _, phase in
                switch phase {
                case .background: firstOpen.wentAway()
                case .active:
                    firstOpen.cameBack()
                    catching.cameToTheFront()
                default: break
                }
            }
    }
}
