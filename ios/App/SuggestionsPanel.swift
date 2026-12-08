import BoppinKit
import SwiftUI
import UIKit

/// boppin.de's `.suggest` under the Paste box: up to five Suggestions, the "Bop this link" row, or a note.
/// Rows the keyboard, or with it away the screen's bottom, would cover scroll inside the panel, and dragging them
/// puts the keyboard away.
struct SuggestionsPanel: View {
    let panel: PasteBox.Panel
    let pick: (String) -> Void
    private let keyboard = Keyboard.shared
    @State private var rowsHeight = 0.0
    @State private var top = 0.0

    var body: some View {
        Group {
            switch panel {
            case .none:
                EmptyView()
            case .songs(let songs):
                rows {
                    ForEach(songs, id: \.self) { song in
                        RowButton(action: { pick(song.link) }) {
                            Cover(url: song.cover)
                            RowText(title: song.title, artist: song.artist, album: song.album)
                        }
                    }
                }
            case .linkRow(let link, let isrc):
                rows {
                    RowButton(action: { pick(link) }) {
                        Image(systemName: "link")
                            .scaledFont(size: 18, weight: .semibold, relativeTo: .body)
                            .frame(width: 44, height: 44)
                            .accessibilityHidden(true)
                        RowText(title: String(localized: isrc ? Texts.songSearchIsrcRow : Texts.songSearchLinkRow), artist: link, album: nil)
                    }
                }
            case .note(let note):
                NoteText(note: note)
            }
        }
        .padding(6)
        .frame(maxWidth: .infinity)
        .background(Color(uiColor: .systemBackground), in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(Color.primary.opacity(0.28)))
        .onGeometryChange(for: Double.self) { $0.frame(in: .global).minY } action: { top = $0 }
    }

    /// The panel's padding and a gap above the keyboard come off the room the rows have, as on boppin.de. The
    /// screen doesn't scroll, so with the keyboard away the rows stop above the home indicator.
    private func rows<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        let room = max(120, keyboard.visibleBottom - top - 6 - 6 - 8)
        return ScrollView {
            VStack(spacing: 0, content: content)
                .onGeometryChange(for: Double.self) { $0.size.height } action: { rowsHeight = $0 }
        }
        .frame(height: min(rowsHeight, room))
        .scrollBounceBehavior(.basedOnSize)
        .scrollDismissesKeyboard(.immediately)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text(Texts.songSearchListLabel))
    }
}

private struct RowButton<Label: View>: View {
    let action: () -> Void
    @ViewBuilder let label: () -> Label

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12, content: label)
                .padding(.vertical, 6)
                .padding(.horizontal, 8)
                .frame(maxWidth: .infinity, minHeight: 56, alignment: .leading)
                .contentShape(Rectangle())
        }
        .buttonStyle(RowStyle())
        .accessibilityElement(children: .combine)
    }
}

/// boppin.de's `.song.on` while pressed.
private struct RowStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundStyle(.primary)
            .background(Color.primary.opacity(configuration.isPressed ? 0.08 : 0), in: RoundedRectangle(cornerRadius: 10))
    }
}

/// The cover from the music app, on the empty sleeve while it loads. A Screens run shows boppin's missing-cover
/// drawing, as its Bop page does: the covers come from Deezer, not the stand-in, and would make a picture depend on
/// Deezer's answer and its timing; and the store listing's pictures, taken in a Screens run, may show no album cover.
private struct Cover: View {
    let url: URL?

    var body: some View {
        let sleeve = RoundedRectangle(cornerRadius: 4).fill(Color(uiColor: .secondarySystemBackground))
        Group {
            if BuildSettings.main.screensRun {
                Sleeve(art: nil)
            } else if let url {
                AsyncImage(url: url) { image in
                    image.resizable().scaledToFill()
                } placeholder: {
                    sleeve
                }
            } else {
                sleeve
            }
        }
        .frame(width: 44, height: 44)
        .clipShape(RoundedRectangle(cornerRadius: 4))
        .accessibilityHidden(true)
    }
}

/// Whole, where boppin.de cuts each to a line: a cut line is text a person at a larger text size can't read.
/// `suggestion` names the row's text for `falseAlarms` in UITests/AccessibilityAudit.swift.
private struct RowText: View {
    let title: String
    let artist: String
    let album: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(title)
                .scaledFont(size: 16, weight: .semibold, relativeTo: .callout)
                .tracking(-0.16)
                .accessibilityIdentifier("suggestion")
            Text(artist)
                .scaledFont(size: 14, relativeTo: .subheadline)
                .foregroundStyle(.muted)
                .accessibilityIdentifier("suggestion")
            if let album {
                Text(album)
                    .scaledFont(size: 13, relativeTo: .footnote)
                    .italic()
                    .foregroundStyle(.muted)
                    .accessibilityIdentifier("suggestion")
            }
        }
    }
}

/// boppin.de's `.suggest .note`, read out as its status region is.
private struct NoteText: View {
    let note: PasteBox.Note

    var body: some View {
        let said = Texts.says(note)
        HStack(spacing: 10) {
            Text(said)
                .scaledFont(size: 15, relativeTo: .subheadline)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
            // Not in a Screens run, where nothing moves on its own.
            if note == .finding, !BuildSettings.main.screensRun {
                ProgressView().controlSize(.small)
            }
        }
        .foregroundStyle(.muted)
        .padding(.vertical, 16)
        .padding(.horizontal, 10)
        .frame(maxWidth: .infinity)
        .onAppear { AccessibilityNotification.Announcement(said).post() }
        .onChange(of: said) { _, now in AccessibilityNotification.Announcement(now).post() }
    }
}
