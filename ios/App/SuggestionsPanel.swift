import BoppinKit
import SwiftUI
import UIKit

struct SuggestionsPanel: View {
    let panel: PasteBox.Panel
    let pick: (String, URL?) -> Void
    @Environment(\.locale) private var locale

    var body: some View {
        Group {
            switch panel {
            case .none:
                EmptyView()
            case .songs(let songs):
                rows {
                    ForEach(Array(PasteScreenLayout.drawnUpward(songs).enumerated()), id: \.element) { drawn in
                        let song = drawn.element
                        RowButton(action: { pick(song.link, song.cover) }) {
                            Cover(url: song.cover)
                            RowText(title: song.title, artist: song.artist, album: song.album)
                        }
                        .accessibilitySortPriority(PasteScreenLayout.readingPriority(drawnAt: drawn.offset))
                    }
                }
            case .linkRow(let link, let isrc):
                rows {
                    RowButton(action: { pick(link, nil) }) {
                        Image(systemName: "link")
                            .scaledFont(size: 18, weight: .semibold, relativeTo: .body)
                            .frame(width: Look.Measures.suggestionCover, height: Look.Measures.suggestionCover)
                            .accessibilityHidden(true)
                        RowText(
                            title: Texts.localized(
                                isrc ? Texts.songSearchIsrcRow : Texts.songSearchLinkRow, locale: locale),
                            artist: link, album: nil)
                    }
                }
            case .note(let note):
                TallScrolls { NoteText(note: note) }
            }
        }
        .padding(Look.Measures.suggestionsPadding)
        .frame(maxWidth: .infinity)
        .background(Look.Colours.bg, in: RoundedRectangle(cornerRadius: Look.Measures.suggestionsRadius))
        .overlay(
            RoundedRectangle(cornerRadius: Look.Measures.suggestionsRadius).strokeBorder(
                Look.Colours.suggestionsEdge, lineWidth: Look.Measures.suggestionsEdge))
    }

    private func rows<Content: View>(@ViewBuilder _ content: @escaping () -> Content) -> some View {
        TallScrolls {
            VStack(spacing: 0, content: content)
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text(Texts.songSearchListLabel))
    }
}

private struct RowButton<Label: View>: View {
    let action: () -> Void
    @ViewBuilder let label: () -> Label

    var body: some View {
        Button(action: action) {
            HStack(spacing: Look.Measures.suggestionRowGap, content: label)
                .padding(.vertical, Look.Measures.suggestionRowPaddingVertical)
                .padding(.horizontal, Look.Measures.suggestionRowPaddingHorizontal)
                .frame(maxWidth: .infinity, minHeight: Look.Measures.suggestionRow, alignment: .leading)
                .contentShape(Rectangle())
        }
        .buttonStyle(RowStyle(radius: Look.Measures.suggestionRowRadius))
        .accessibilityElement(children: .combine)
    }
}

struct RowStyle: ButtonStyle {
    let radius: CGFloat

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundStyle(Look.Colours.fg)
            .background(
                configuration.isPressed ? Look.Colours.pressedRow : Color.clear,
                in: RoundedRectangle(cornerRadius: radius))
    }
}

/// The store listing's pictures, taken in a Screens run, may show no album cover.
private struct Cover: View {
    let url: URL?
    @Environment(Covers.self) private var covers: Covers?

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: Look.Measures.suggestionCoverRadius)
        Group {
            switch covers?.shows(url, for: .suggestion) ?? .drawnRecord {
            case .cover: Sleeve(art: covers?.image(url))
            case .emptySleeve: shape.fill(Look.Colours.coverSleeve)
            case .drawnRecord: Sleeve(art: nil)
            }
        }
        .frame(width: Look.Measures.suggestionCover, height: Look.Measures.suggestionCover)
        .clipShape(shape)
        .accessibilityHidden(true)
        .onAppear { covers?.load(url, for: .suggestion) }
    }
}

/// Whole, where boppin.de cuts each to a line: a cut line is text a person at a larger text size can't read.
private struct RowText: View {
    let title: String
    let artist: String
    let album: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(title)
                .scaledFont(size: Look.Measures.suggestionTitle, weight: .semibold, relativeTo: .callout)
                .tracking(Look.Measures.suggestionTitle * Look.Measures.suggestionTitleTracking)
                .accessibilityIdentifier("suggestion")
            Text(artist)
                .scaledFont(size: Look.Measures.suggestionArtist, relativeTo: .subheadline)
                .foregroundStyle(.muted)
                .accessibilityIdentifier("suggestion")
            if let album {
                Text(album)
                    .scaledFont(size: Look.Measures.suggestionAlbum, relativeTo: .footnote)
                    .italic()
                    .foregroundStyle(.muted)
                    .accessibilityIdentifier("suggestion")
            }
        }
    }
}

private struct NoteText: View {
    let note: PasteBox.Note
    @Environment(\.locale) private var locale

    var body: some View {
        let said = Texts.says(note, locale: locale)
        HStack(spacing: 10) {
            Text(said)
                .scaledFont(size: Look.Measures.suggestionsNote, relativeTo: .subheadline)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
            if note == .finding, !BuildSettings.main.screensRun {
                ProgressView().controlSize(.small)
            }
        }
        .foregroundStyle(.muted)
        .padding(.vertical, Look.Measures.suggestionsNotePaddingVertical)
        .padding(.horizontal, Look.Measures.suggestionsNotePaddingHorizontal)
        .frame(maxWidth: .infinity)
        .onAppear { AccessibilityNotification.Announcement(said).post() }
        .onChange(of: said) { _, now in AccessibilityNotification.Announcement(now).post() }
    }
}
