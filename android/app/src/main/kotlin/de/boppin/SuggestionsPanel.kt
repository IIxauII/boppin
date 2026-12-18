package de.boppin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.traversalIndex
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em

/** A row's cover, 44 dp, at a phone's densest screens. */
private const val ROW_COVER_PIXELS = 176

/**
 * boppin.de's `.suggest` above the Paste box: up to five Suggestions, the best match next to the box, the "Bop this
 * link" row, or a note. Rows that don't fit under the top row scroll inside the panel, and dragging them puts the
 * keyboard away.
 */
@Composable
fun SuggestionsPanel(
    panel: PasteBox.Panel,
    pick: (Suggestion) -> Unit,
    pickLink: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    if (panel == PasteBox.Panel.None) return
    val colours = Look.Colours.current
    val shape = RoundedCornerShape(Look.Measures.suggestionsRadius)
    Box(
        modifier
            .fillMaxWidth()
            .background(colours.bg, shape)
            .border(BorderStroke(Look.Measures.suggestionsEdge, colours.suggestionsEdge), shape)
            .padding(Look.Measures.suggestionsPadding)
    ) {
        when (panel) {
            PasteBox.Panel.None -> {}

            is PasteBox.Panel.Songs ->
                Rows {
                    val drawn = PasteScreenLayout.drawnUpward(panel.songs)
                    for ((index, song) in drawn.withIndex()) {
                        key(song.link) {
                            val cover = coverLoad(song.cover, CoverTries.Place.Suggestion, ROW_COVER_PIXELS)
                            // A failed cover isn't picked with its song: the record would try it again for its label.
                            val picked = if (cover == CoverLoad.Missing) song.copy(cover = null) else song
                            SuggestionRow(
                                onClick = { pick(picked) },
                                readingIndex = PasteScreenLayout.readingIndex(index, drawn.size)
                            ) {
                                Sleeve(cover, Modifier.size(Look.Measures.suggestionCover))
                                RowText(song.title, song.artist, song.album)
                            }
                        }
                    }
                }

            is PasteBox.Panel.LinkRow ->
                Rows {
                    SuggestionRow(onClick = { pickLink(panel.link) }) {
                        Icon(
                            painterResource(R.drawable.ic_link),
                            contentDescription = null,
                            tint = colours.fg,
                            modifier = Modifier.size(Look.Measures.suggestionCover).wrapContentSize()
                        )
                        RowText(
                            stringResource(if (panel.isrc) R.string.songSearchIsrcRow else R.string.songSearchLinkRow),
                            panel.link,
                            album = null
                        )
                    }
                }

            is PasteBox.Panel.Note -> NoteText(panel.note)
        }
    }
}

@Composable
private fun Rows(content: @Composable ColumnScope.() -> Unit) {
    val keyboard = LocalSoftwareKeyboardController.current
    val putKeyboardAway =
        remember(keyboard) {
            object : NestedScrollConnection {
                override fun onPreScroll(available: Offset, source: NestedScrollSource): Offset {
                    if (source == NestedScrollSource.UserInput) keyboard?.hide()
                    return Offset.Zero
                }
            }
        }
    val label = stringResource(R.string.songSearchListLabel)
    Column(
        Modifier
            .nestedScroll(putKeyboardAway)
            // Opens on the rows next to the box, and scrolls up to the rest.
            .verticalScroll(rememberScrollState(), reverseScrolling = true)
            .semantics {
                contentDescription = label
                isTraversalGroup = true
            },
        content = content
    )
}

/** boppin.de's `.song`, the same grey while pressed as in every build. */
@Composable
private fun SuggestionRow(onClick: () -> Unit, readingIndex: Float = 0f, content: @Composable RowScope.() -> Unit) {
    Row(
        modifier =
            Modifier
                .semantics { traversalIndex = readingIndex }
                .fillMaxWidth()
                .heightIn(min = Look.Measures.suggestionRow)
                .tappableRow(RoundedCornerShape(Look.Measures.suggestionRowRadius), onClick = onClick)
                .padding(
                    horizontal = Look.Measures.suggestionRowPaddingHorizontal,
                    vertical = Look.Measures.suggestionRowPaddingVertical
                ),
        horizontalArrangement = Arrangement.spacedBy(Look.Measures.suggestionRowGap),
        verticalAlignment = Alignment.CenterVertically,
        content = content
    )
}

/** Whole, where boppin.de cuts each to a line: a cut line is text a person at a larger text size can't read. */
@Composable
private fun RowScope.RowText(title: String, artist: String, album: String?) {
    // Material's own line heights would make each row taller, and fewer of them fit above the keyboard.
    val muted = Look.Colours.current.muted
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
        Text(
            title,
            fontSize = Look.Measures.suggestionTitle,
            lineHeight = Look.Measures.suggestionTitleLineHeight.em,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = Look.Measures.suggestionTitleTracking.em
        )
        Text(
            artist,
            fontSize = Look.Measures.suggestionArtist,
            lineHeight = Look.Measures.suggestionArtistLineHeight.em,
            color = muted
        )
        if (album !=
            null
        ) {
            Text(
                album,
                fontSize = Look.Measures.suggestionAlbum,
                lineHeight = Look.Measures.suggestionArtistLineHeight.em,
                fontStyle = FontStyle.Italic,
                color = muted
            )
        }
    }
}

/** boppin.de's `.suggest .note`, read out as its status region is. */
@Composable
private fun NoteText(note: PasteBox.Note) {
    val muted = Look.Colours.current.muted
    Row(
        Modifier.fillMaxWidth().padding(
            horizontal = Look.Measures.suggestionsNotePaddingHorizontal,
            vertical = Look.Measures.suggestionsNotePaddingVertical
        ),
        horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            Texts.says(note, LocalResources.current),
            color = muted,
            fontSize = Look.Measures.suggestionsNote,
            lineHeight = Look.Measures.suggestionsNoteLineHeight.em,
            textAlign = TextAlign.Center,
            modifier = Modifier.weight(1f, fill = false).semantics { liveRegion = LiveRegionMode.Polite }
        )
        // Not in a Screens run, where nothing moves on its own.
        if (note == PasteBox.Note.Finding && !BuildConfig.SCREENS_RUN) {
            CircularProgressIndicator(
                Modifier.size(Look.Measures.spinner),
                color = muted,
                strokeWidth = Look.Measures.spinnerStroke
            )
        }
    }
}
