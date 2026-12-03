#if canImport(UIKit)
import SwiftUI
import UIKit

extension ShapeStyle where Self == Color {
    /// boppin.de's `--muted` (`../website/src/styles.ts`), for text that steps back: the album, "bopping". The
    /// system's `.secondary` is lighter, and fails the accessibility audit's contrast check on white.
    public static var muted: Color {
        Color(uiColor: UIColor { traits in
            UIColor(white: traits.userInterfaceStyle == .dark ? 154 / 255 : 110 / 255, alpha: 1)
        })
    }
}
#endif
