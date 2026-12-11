import BoppinKit
import SwiftUI

/// How to share's picture: a music app's share sheet, with boppin's three entries marked lightly and every other one a
/// shape without words, so only boppin's read as something to tap. Picked from four in a prototype
/// (`prototype/how-to-share-picture-288`).
struct ShareSheetPicture: View {
    var body: some View {
        VStack(spacing: 0) {
            Color.clear.frame(height: 36)
            VStack(spacing: 16) {
                header
                spread(4) { Circle().fill(Self.shape).frame(width: 52, height: 52) }
                    .padding(.horizontal, 6)
                apps
                actions
            }
            .padding(.horizontal, 14)
            .padding(.top, 16)
            .padding(.bottom, 14)
            .background(Color(uiColor: .systemBackground), in: UnevenRoundedRectangle(topLeadingRadius: 24, topTrailingRadius: 24))
        }
        .background(Self.musicApp)
        .clipShape(RoundedRectangle(cornerRadius: 28))
        .overlay(RoundedRectangle(cornerRadius: 28).strokeBorder(Self.edge))
        // A picture, so its words grow only so far, as a screenshot's would: at the largest sizes "boppin" broke over
        // two lines under its tile. The words under the picture say what it shows, and grow all the way.
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        // Hidden, not only left out by `.ignore`: the audit still checked the words inside, as text of their own.
        .accessibilityHidden(true)
        .overlay {
            Color.clear
                .contentShape(Rectangle())
                .accessibilityElement()
                .accessibilityLabel(Texts.howToSharePicture())
                .accessibilityAddTraits(.isImage)
        }
    }

    private var header: some View {
        HStack(spacing: 12) {
            RoundedRectangle(cornerRadius: 8).fill(Self.shape).frame(width: 40, height: 40)
            VStack(alignment: .leading, spacing: 6) {
                Capsule().fill(Self.shape).frame(width: 130, height: 10)
                Capsule().fill(Self.faintShape).frame(width: 84, height: 8)
            }
            Spacer(minLength: 0)
            Circle().fill(Self.faintShape).frame(width: 28, height: 28)
        }
    }

    private var apps: some View {
        HStack(alignment: .top, spacing: 0) {
            appTile
            Spacer(minLength: 4)
            VStack(spacing: 4) {
                // An app icon keeps its colours in dark mode, as the share sheet shows it.
                StillRecord()
                    .padding(4)
                    .frame(width: 56, height: 56)
                    .background(Color.white, in: RoundedRectangle(cornerRadius: 14))
                    .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(Color.black.opacity(0.15)))
                Text(verbatim: "boppin")
                    .scaledFont(size: 11, relativeTo: .caption2)
                    .lineLimit(1)
                    .fixedSize()
            }
            .padding(6)
            .marked(cornerRadius: 18)
            Spacer(minLength: 4)
            appTile
            Spacer(minLength: 4)
            appTile
        }
    }

    private var appTile: some View {
        RoundedRectangle(cornerRadius: 14).fill(Self.shape).frame(width: 56, height: 56).padding(6)
    }

    private var actions: some View {
        VStack(spacing: 4) {
            VStack(spacing: 0) {
                actionShape(width: 112)
                actionShape(width: 88)
            }
            // Each action's symbol is its `CFBundleSymbolName` in `ShareLink/Info.plist` and `Open/Info.plist`.
            action(Texts.shareBoppinLinkTitle, symbol: "square.and.arrow.up")
            action(Texts.openInBoppinTitle, symbol: "arrow.up.forward.app")
        }
        .padding(4)
        .background(Color(uiColor: .secondarySystemBackground), in: RoundedRectangle(cornerRadius: 14))
    }

    private func actionShape(width: CGFloat) -> some View {
        HStack {
            Capsule().fill(Self.shape).frame(width: width, height: 9)
            Spacer(minLength: 8)
            RoundedRectangle(cornerRadius: 5).fill(Self.shape).frame(width: 18, height: 18)
        }
        .padding(.horizontal, 12)
        .frame(height: 40)
    }

    private func action(_ title: LocalizedStringResource, symbol: String) -> some View {
        HStack(spacing: 8) {
            Text(title)
                .scaledFont(size: 15, relativeTo: .subheadline)
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            Image(systemName: symbol)
                .scaledFont(size: 17, relativeTo: .subheadline)
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .frame(minHeight: 40)
        .marked(cornerRadius: 10)
    }

    private func spread<Item: View>(_ count: Int, @ViewBuilder _ item: () -> Item) -> some View {
        let item = item()
        return HStack(spacing: 0) {
            ForEach(0..<count, id: \.self) { index in
                item
                if index < count - 1 { Spacer(minLength: 4) }
            }
        }
    }

    private static let musicApp = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 0.25, alpha: 1) : UIColor(white: 0.56, alpha: 1) })
    private static let shape = Color.primary.opacity(0.10)
    private static let faintShape = Color.primary.opacity(0.06)
    private static let edge = Color.primary.opacity(0.12)
}

private extension View {
    /// boppin's own entries: a faint tint and edge, enough to find them and no more.
    func marked(cornerRadius: CGFloat) -> some View {
        background(Color.primary.opacity(0.06), in: RoundedRectangle(cornerRadius: cornerRadius))
            .overlay(RoundedRectangle(cornerRadius: cornerRadius).strokeBorder(Color.primary.opacity(0.10)))
    }
}
