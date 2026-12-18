import SwiftUI

extension View {
    /// boppin.de's font size at the default text size, growing and shrinking with the person's text size as
    /// `style` does. Every text in the app takes its font from here: a fixed size fails the accessibility audit's
    /// Dynamic Type check.
    public func scaledFont(size: CGFloat, weight: Font.Weight = .regular, relativeTo style: Font.TextStyle) -> some View
    {
        modifier(ScaledFont(size: size, weight: weight, style: style))
    }
}

private struct ScaledFont: ViewModifier {
    @ScaledMetric private var size: CGFloat
    let weight: Font.Weight

    init(size: CGFloat, weight: Font.Weight, style: Font.TextStyle) {
        _size = ScaledMetric(wrappedValue: size, relativeTo: style)
        self.weight = weight
    }

    func body(content: Content) -> some View {
        content.font(.system(size: size, weight: weight))
    }
}
