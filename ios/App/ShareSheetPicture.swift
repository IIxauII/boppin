import BoppinKit
import SwiftUI

struct ShareSheetPicture: View {
    @Environment(\.locale) private var locale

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
        .overlay(RoundedRectangle(cornerRadius: 28).strokeBorder(PictureChrome.edge))
        .asAPicture()
        // Hidden, as with `.ignore` alone the accessibility audit still checked the words inside.
        .accessibilityHidden(true)
        .overlay {
            Color.clear
                .contentShape(Rectangle())
                .accessibilityElement()
                .accessibilityLabel(Texts.howToSharePicture(locale: locale))
                .accessibilityAddTraits(.isImage)
        }
    }

    private var header: some View {
        HStack(spacing: 12) {
            RoundedRectangle(cornerRadius: 8).fill(PictureChrome.shape).frame(width: 40, height: 40)
            VStack(alignment: .leading, spacing: 6) {
                Capsule().fill(PictureChrome.shape).frame(width: 130, height: 10)
                Capsule().fill(PictureChrome.faintShape).frame(width: 84, height: 8)
            }
            Spacer(minLength: 0)
            Circle().fill(PictureChrome.faintShape).frame(width: 28, height: 28)
        }
    }

    private var apps: some View {
        HStack(alignment: .top, spacing: 0) {
            appTile
            Spacer(minLength: 4)
            VStack(spacing: 4) {
                BoppinIconTile(size: 56, padding: 4, cornerRadius: 14)
                Text(verbatim: "boppin")
                    .scaledFont(size: 11, relativeTo: .caption2)
                    .lineLimit(1)
                    .fixedSize()
            }
            .padding(6)
            .pictureHighlight(cornerRadius: 18)
            Spacer(minLength: 4)
            appTile
            Spacer(minLength: 4)
            appTile
        }
    }

    private var appTile: some View {
        RoundedRectangle(cornerRadius: 14).fill(PictureChrome.shape).frame(width: 56, height: 56).padding(6)
    }

    private var actions: some View {
        ShareSheetActions {
            HStack {
                Capsule().fill(PictureChrome.shape).frame(width: 112, height: 9)
                Spacer(minLength: 8)
                RoundedRectangle(cornerRadius: 5).fill(PictureChrome.shape).frame(width: 18, height: 18)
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
        .pictureHighlight(cornerRadius: 10)
    }
}

enum PictureChrome {
    static let shape = Color.primary.opacity(0.10)
    static let faintShape = Color.primary.opacity(0.06)
    static let edge = Color.primary.opacity(0.12)
}

struct BoppinIconTile: View {
    let size: CGFloat
    let padding: CGFloat
    let cornerRadius: CGFloat

    var body: some View {
        // System menus keep an app icon's colours in dark mode.
        StillRecord()
            .padding(padding)
            .frame(width: size, height: size)
            .background(Color.white, in: RoundedRectangle(cornerRadius: cornerRadius))
            .overlay(RoundedRectangle(cornerRadius: cornerRadius).strokeBorder(Color.black.opacity(0.15)))
    }
}

extension View {
    /// A picture's words grow only so far: at the largest sizes "boppin" broke over two lines under its tile.
    func asAPicture() -> some View {
        dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }

    func pictureHighlight(cornerRadius: CGFloat) -> some View {
        background(PictureChrome.faintShape, in: RoundedRectangle(cornerRadius: cornerRadius))
            .overlay(RoundedRectangle(cornerRadius: cornerRadius).strokeBorder(PictureChrome.shape))
    }
}
