#if canImport(UIKit)
import SwiftUI
import UIKit

/// boppin's record, still, as the icon beside a share sheet's header naming the song: the Bop page's and the Second
/// share sheet's. The cover, when there is one, goes beside it as the link's image.
@MainActor
public enum ShareSheetRecord {
    /// On white, as the app icon has it: on its own the black disc goes under in a dark sheet.
    public static let picture: UIImage? = {
        let renderer = ImageRenderer(
            content: StillRecord().padding(14).frame(width: 180, height: 180).background(Color.white))
        renderer.scale = 3
        return renderer.uiImage
    }()
}
#endif
