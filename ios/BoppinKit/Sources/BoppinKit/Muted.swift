#if canImport(UIKit)
import SwiftUI

extension ShapeStyle where Self == Color {
    /// The system's `.secondary` is lighter, and fails the accessibility audit's contrast check on white.
    public static var muted: Color {
        Look.Colours.muted
    }
}
#endif
