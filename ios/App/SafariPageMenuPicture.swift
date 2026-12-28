import BoppinKit
import SwiftUI

struct SafariPageMenuPicture: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            pageMenu
            addressBar
        }
        .padding(12)
        .frame(maxWidth: 300)
        .background(Color(uiColor: .systemGroupedBackground), in: RoundedRectangle(cornerRadius: 18))
        .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(PictureChrome.edge))
        .asAPicture()
        // The step's text above already names each tap.
        .accessibilityHidden(true)
    }

    private var pageMenu: some View {
        VStack(spacing: 4) {
            HStack(spacing: 8) {
                RoundedRectangle(cornerRadius: 4).fill(PictureChrome.shape).frame(width: 16, height: 16)
                Capsule().fill(PictureChrome.shape).frame(width: 88, height: 8)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 10)
            .frame(height: 28)
            Rectangle().fill(PictureChrome.edge).frame(height: 1).padding(.horizontal, 6)
            HStack(spacing: 8) {
                BoppinIconTile(size: 22, padding: 2, cornerRadius: 6)
                Text(verbatim: "boppin")
                    .scaledFont(size: 14, weight: .semibold, relativeTo: .subheadline)
                    .lineLimit(1)
                Image(systemName: "exclamationmark.triangle.fill")
                    .scaledFont(size: 13, relativeTo: .caption)
                    .foregroundStyle(.orange)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 6)
            .pictureHighlight(cornerRadius: 10)
        }
        .padding(6)
        .safariSurface()
    }

    private var addressBar: some View {
        HStack(spacing: 10) {
            pageMenuIcon
                .padding(.horizontal, 8)
                .padding(.vertical, 6)
                .pictureHighlight(cornerRadius: 9)
            Spacer(minLength: 4)
            Capsule().fill(PictureChrome.shape).frame(width: 96, height: 8)
            Spacer(minLength: 4)
            Image(systemName: "arrow.clockwise")
                .scaledFont(size: 13, weight: .medium, relativeTo: .caption)
                .foregroundStyle(.muted)
                .padding(.trailing, 4)
        }
        .padding(.horizontal, 6)
        .padding(.vertical, 5)
        .safariSurface()
    }

    private var pageMenuIcon: some View {
        VStack(alignment: .leading, spacing: 2) {
            RoundedRectangle(cornerRadius: 1.5)
                .strokeBorder(Look.Colours.fg, lineWidth: 1.3)
                .frame(width: 14, height: 6)
            Capsule().fill(Look.Colours.fg).frame(width: 14, height: 1.4)
            Capsule().fill(Look.Colours.fg).frame(width: 10, height: 1.4)
        }
        .overlay(alignment: .topTrailing) {
            Circle()
                .fill(.orange)
                .frame(width: 5, height: 5)
                .offset(x: 3, y: -2)
        }
    }
}

extension View {
    fileprivate func safariSurface() -> some View {
        background(Color(uiColor: .secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 14))
            .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(PictureChrome.edge))
    }
}
