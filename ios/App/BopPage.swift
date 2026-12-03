import BoppinKit
import SwiftUI
import UIKit

/// A bop's page, as boppin.de's: the title across, then the artist and the album beside Copy and Share.
/// The cover, the record and the music apps come with #107.
struct BopPage: View {
    let bop: Bop
    /// Copy is filled for the Maker, who came to copy the link.
    let maker: Bool
    @Environment(\.dynamicTypeSize) private var textSize

    var body: some View {
        // At the accessibility text sizes the artist beside Copy and Share would wrap a word to a line.
        let byline = textSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 14))
            : AnyLayout(HStackLayout(spacing: 14))
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text(bop.title)
                    .scaledFont(size: 34, weight: .bold, relativeTo: .largeTitle)
                    .tracking(-1.2)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.isHeader)
                byline {
                    VStack(alignment: .leading, spacing: 4) {
                        if !bop.artist.isEmpty {
                            Text(bop.artist).scaledFont(size: 19, relativeTo: .title3)
                        }
                        if let album = bop.album {
                            Text(album).scaledFont(size: 15, relativeTo: .subheadline).foregroundStyle(.secondary)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    PassOnButtons(passOn: PassOn(bop), copyFilled: maker)
                }
                .padding(.top, 8)
                .padding(.bottom, 20)
                Divider()
            }
            .padding(.horizontal, 20)
            .padding(.top, 8)
            .frame(maxWidth: 600)
            .frame(maxWidth: .infinity)
        }
        .navigationBarTitleDisplayMode(.inline)
    }
}

/// Copy puts the short link on the clipboard; Share hands the system share sheet the short link alone.
private struct PassOnButtons: View {
    let passOn: PassOn
    let copyFilled: Bool
    @State private var copied = false

    var body: some View {
        HStack(spacing: 8) {
            Button(action: copy) {
                RoundFace(symbol: "doc.on.doc", filled: copyFilled)
            }
            .accessibilityLabel(Text(Texts.copyLink))
            .overlay(alignment: .top) {
                if copied {
                    Text(Texts.copied)
                        .scaledFont(size: 14, weight: .semibold, relativeTo: .subheadline)
                        .foregroundStyle(Color(uiColor: .systemBackground))
                        .padding(.horizontal, 14)
                        .padding(.vertical, 7)
                        .background(Capsule().fill(Color.primary))
                        .fixedSize()
                        .offset(y: -40)
                        .transition(.opacity.combined(with: .offset(y: 6)))
                        .accessibilityHidden(true)
                }
            }
            ShareLink(item: passOn.link) {
                RoundFace(symbol: "square.and.arrow.up", filled: false)
            }
            .accessibilityLabel(Text(Texts.share))
        }
    }

    private func copy() {
        UIPasteboard.general.string = passOn.clipboardText
        AccessibilityNotification.Announcement(String(localized: Texts.copied)).post()
        withAnimation(.easeOut(duration: 0.2)) { copied = true }
        Task {
            try? await Task.sleep(for: .seconds(1.6))
            withAnimation { copied = false }
        }
    }
}

/// boppin.de's `.round` button, and `.round.filled`.
private struct RoundFace: View {
    let symbol: String
    let filled: Bool

    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: 18, weight: .medium))
            .frame(width: 48, height: 48)
            .foregroundStyle(filled ? Color(uiColor: .systemBackground) : .primary)
            .background(Circle().fill(filled ? Color.primary : .clear))
            .overlay(Circle().strokeBorder(filled ? Color.primary : Color.primary.opacity(0.28)))
    }
}
