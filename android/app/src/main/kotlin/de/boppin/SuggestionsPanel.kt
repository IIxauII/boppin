package de.boppin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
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
import androidx.compose.ui.unit.sp

/** A row's cover, 44 dp, at a phone's densest screens. */
private const val ROW_COVER_PIXELS = 176

/**
 * boppin.de's `.suggest` above the Paste box: up to five Suggestions, the best match next to the box, the "Bop this
 * link" row, or a note. Rows that don't fit under the top row scroll inside the panel, and dragging them puts the
 * keyboard away.
 */
@Composable
fun SuggestionsPanel(panel: PasteBox.Panel, pick: (Suggestion) -> Unit, pickLink: (String) -> Unit, modifier: Modifier = Modifier) {
    if (panel == PasteBox.Panel.None) return
    val shape = RoundedCornerShape(16.dp)
    Box(
        modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.background, shape)
            .border(BorderStroke(1.dp, BoppinColors.lineStrong), shape)
            .padding(6.dp),
    ) {
        when (panel) {
            PasteBox.Panel.None -> {}
            is PasteBox.Panel.Songs ->
                Rows {
                    val drawn = PasteScreenLayout.drawnUpward(panel.songs)
                    for ((index, song) in drawn.withIndex()) {
                        key(song.link) {
                            SuggestionRow(onClick = { pick(song) }, readingIndex = PasteScreenLayout.readingIndex(index, drawn.size)) {
                                Sleeve(loadedCover(song.cover, ROW_COVER_PIXELS), Modifier.size(44.dp))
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
                            tint = MaterialTheme.colorScheme.onBackground,
                            modifier = Modifier.size(44.dp).wrapContentSize(),
                        )
                        RowText(stringResource(if (panel.isrc) R.string.songSearchIsrcRow else R.string.songSearchLinkRow), panel.link, album = null)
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
        content = content,
    )
}

/** boppin.de's `.song`, with the pressed look Android's own ripple gives. */
@Composable
private fun SuggestionRow(onClick: () -> Unit, readingIndex: Float = 0f, content: @Composable RowScope.() -> Unit) {
    val shape = RoundedCornerShape(10.dp)
    Row(
        modifier =
            Modifier
                .semantics { traversalIndex = readingIndex }
                .fillMaxWidth()
                .heightIn(min = 56.dp)
                .clip(shape)
                .clickable(role = Role.Button, onClick = onClick)
                .padding(horizontal = 8.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
        content = content,
    )
}

/** Whole, where boppin.de cuts each to a line: a cut line is text a person at a larger text size can't read. */
@Composable
private fun RowScope.RowText(title: String, artist: String, album: String?) {
    // boppin.de's line heights: Material's own would make each row taller, and fewer of them fit above the keyboard.
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
        Text(title, fontSize = 16.sp, lineHeight = 1.3.em, fontWeight = FontWeight.SemiBold, letterSpacing = (-0.16).sp)
        Text(artist, fontSize = 14.sp, lineHeight = 1.35.em, color = BoppinColors.muted)
        if (album != null) Text(album, fontSize = 13.sp, lineHeight = 1.35.em, fontStyle = FontStyle.Italic, color = BoppinColors.muted)
    }
}

/** boppin.de's `.suggest .note`, read out as its status region is. */
@Composable
private fun NoteText(note: PasteBox.Note) {
    val muted = BoppinColors.muted
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 16.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            Texts.says(note, LocalResources.current),
            color = muted,
            fontSize = 15.sp,
            lineHeight = 1.4.em,
            textAlign = TextAlign.Center,
            modifier = Modifier.weight(1f, fill = false).semantics { liveRegion = LiveRegionMode.Polite },
        )
        // Not in a Screens run, where nothing moves on its own.
        if (note == PasteBox.Note.Finding && !BuildConfig.SCREENS_RUN) {
            CircularProgressIndicator(Modifier.size(14.dp), color = muted, strokeWidth = 2.dp)
        }
    }
}
