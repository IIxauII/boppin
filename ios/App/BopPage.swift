import BoppinKit
import SwiftUI
import UIKit

/// A bop's page, as boppin.de's: the title across, then the artist and the album beside Copy and Share.
/// The cover, the record and the music apps come with #107.
struct BopPage: View {
    let bop: Bop
    /// Copy is filled for the Maker, who came to copy the link.
    let maker: Bool

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text(bop.title)
                    .font(.system(size: 34, weight: .bold))
                    .tracking(-1.2)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.isHeader)
                HStack(spacing: 14) {
                    VStack(alignment: .leading, spacing: 4) {
                        if !bop.artist.isEmpty {
                            Text(bop.artist).font(.system(size: 19))
                        }
                        if let album = bop.album {
                            Text(album).font(.system(size: 15)).foregroundStyle(.secondary)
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
                Image(systemName: "doc.on.doc")
                    .font(.system(size: 18, weight: .medium))
                    .frame(width: 48, height: 48)
                    .foregroundStyle(copyFilled ? Color(uiColor: .systemBackground) : .primary)
                    .background(Circle().fill(copyFilled ? Color.primary : .clear))
                    .overlay(Circle().strokeBorder(copyFilled ? Color.primary : Color.primary.opacity(0.28)))
            }
            .accessibilityLabel(Text(Texts.copyLink))
            .overlay(alignment: .top) {
                if copied {
                    Text(Texts.copied)
                        .font(.system(size: 14, weight: .semibold))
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
                Image(systemName: "square.and.arrow.up")
                    .font(.system(size: 18, weight: .medium))
                    .frame(width: 48, height: 48)
                    .foregroundStyle(.primary)
                    .overlay(Circle().strokeBorder(Color.primary.opacity(0.28)))
            }
            .accessibilityLabel(Text(Texts.share))
        }
    }

    private func copy() {
        UIPasteboard.general.string = passOn.copied
        AccessibilityNotification.Announcement(String(localized: Texts.copied)).post()
        withAnimation(.easeOut(duration: 0.2)) { copied = true }
        Task {
            try? await Task.sleep(for: .seconds(1.6))
            withAnimation { copied = false }
        }
    }
}
