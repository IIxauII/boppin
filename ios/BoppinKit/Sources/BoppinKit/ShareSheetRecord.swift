#if canImport(UIKit)
import SwiftUI
import UIKit

@MainActor
public enum ShareSheetRecord {
    /// On white: the black disc alone goes under in a dark sheet.
    public static let picture: UIImage? = {
        let renderer = ImageRenderer(
            content: StillRecord().padding(14).frame(width: 180, height: 180).background(Color.white))
        renderer.scale = 3
        return renderer.uiImage
    }()
}
#endif
