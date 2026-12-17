#if canImport(UIKit)
import SwiftUI

extension ShapeStyle where Self == Color {
    /// `Look.Colours.muted`, for text that steps back: the album, "bopping". The system's `.secondary` is lighter, and
    /// fails the accessibility audit's contrast check on white.
    public static var muted: Color {
        Look.Colours.muted
    }
}
#endif
