import BoppinKit
import SwiftUI

struct ShareSheetPicture: View {
    var body: some View {
        VStack(spacing: 0) {
            Color.clear.frame(height: 36)
            VStack(spacing: 16) {
                header
                apps
                actions
            }
            .padding(.horizontal, 14)
            .padding(.top, 16)
            .padding(.bottom, 14)
            .background(
                Color(uiColor: .systemBackground),
                in: UnevenRoundedRectangle(topLeadingRadius: 24, topTrailingRadius: 24))
        }
        .background(Self.musicApp)
        .clipShape(RoundedRectangle(cornerRadius: 28))
        .overlay(RoundedRectangle(cornerRadius: 28).strokeBorder(Self.edge))
        .asAPicture()
        // Hidden, as with `.ignore` alone the accessibility audit still checked the words inside.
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
                // The share sheet keeps an app icon's colours in dark mode.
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
        ShareSheetActions {
            HStack {
                Capsule().fill(Self.shape).frame(width: 112, height: 9)
                Spacer(minLength: 8)
                RoundedRectangle(cornerRadius: 5).fill(Self.shape).frame(width: 18, height: 18)
            }
            .padding(.horizontal, 12)
            .frame(height: 40)
            ShareSheetAction.shareBoppinLink
            ShareSheetAction.openInBoppin
            ShareSheetAction.openInMyMusicApp
        }
    }

    private static let musicApp = Color(
        uiColor: UIColor {
            $0.userInterfaceStyle == .dark ? UIColor(white: 0.25, alpha: 1) : UIColor(white: 0.56, alpha: 1)
        })
    fileprivate static let shape = Color.primary.opacity(0.10)
    fileprivate static let faintShape = Color.primary.opacity(0.06)
    private static let edge = Color.primary.opacity(0.12)
}

struct ShareSheetActions<Actions: View>: View {
    @ViewBuilder let actions: Actions

    var body: some View {
        VStack(spacing: 4) { actions }
            .padding(4)
            .background(Color(uiColor: .secondarySystemBackground), in: RoundedRectangle(cornerRadius: 14))
    }
}

struct ShareSheetAction: View {
    let title: LocalizedStringResource
    /// The action's `CFBundleSymbolName` in its `Info.plist`.
    let symbol: String

    static var shareBoppinLink: Self { Self(title: Texts.shareBoppinLinkTitle, symbol: "square.and.arrow.up") }
    static var openInBoppin: Self { Self(title: Texts.openInBoppinTitle, symbol: "arrow.up.forward.app") }
    static var openInMyMusicApp: Self { Self(title: Texts.openInMyMusicAppTitle, symbol: "music.note") }

    var body: some View {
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
}

extension View {
    /// A picture's words grow only so far: at the largest sizes "boppin" broke over two lines under its tile.
    func asAPicture() -> some View {
        dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }

    fileprivate func marked(cornerRadius: CGFloat) -> some View {
        background(ShareSheetPicture.faintShape, in: RoundedRectangle(cornerRadius: cornerRadius))
            .overlay(RoundedRectangle(cornerRadius: cornerRadius).strokeBorder(ShareSheetPicture.shape))
    }
}
