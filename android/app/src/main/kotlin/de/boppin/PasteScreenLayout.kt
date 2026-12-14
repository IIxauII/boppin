package de.boppin

import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Where the first screen puts the Paste box, the wordmark, the record and the Suggestions, for a keyboard on the
 * screen, a hardware keyboard or none. Places are in dp down from the top of the safe area: the screen inside the
 * system bars and the display cutout, with no keyboard.
 *
 * At rest the box sits at the bottom across the record's lower edge. A keyboard on the screen carries the box, whole,
 * just above it, and the wordmark shrinks into the top row beside the Settings button, or with the phone on its side
 * hides with the top row. The record stays at its rest. The Suggestions, a Song search's note or a refusal's note get
 * the room between the top row and the box, and scroll there where they don't fit. During a wait the box is at its rest
 * and the wordmark small in the top row, while the record waits in the middle ([RecordFlight]).
 *
 * The sizes are the spec's starting values from an iPhone (#305, "Sizes and times"), to tune in the Screens run.
 */
class PasteScreenLayout(screen: Screen, keyboard: Dp, waiting: Boolean = false) {
    /** The safe area with no keyboard. */
    data class Screen(val width: Dp, val height: Dp)

    enum class Wordmark(val width: Dp) {
        /** Above the record. */
        Rest(220.dp),

        /** Beside the Settings button, while the keyboard is up or a wait runs. */
        TopRow(110.dp),
        Hidden(110.dp),
    }

    data class Record(val x: Dp, val y: Dp, val diameter: Dp)

    /** The keyboard counts as up only where it covers the box at rest: a hardware keyboard's bar, lower, doesn't. */
    val keyboardUp: Boolean = keyboard > REST_GAP + BOX_HEIGHT

    // A phone on its side keeps the box and a Suggestion in what the keyboard leaves; a tablet on its side has room.
    val wordmark: Wordmark =
        when {
            !keyboardUp -> if (waiting) Wordmark.TopRow else Wordmark.Rest
            screen.width > screen.height && screen.height < COMPACT_HEIGHT -> Wordmark.Hidden
            else -> Wordmark.TopRow
        }

    val topRowShown: Boolean get() = wordmark != Wordmark.Hidden

    val record: Record = record(screen)

    /** At rest a set distance above the record, as on the spec's iPhone, so a tall screen doesn't part them. */
    val wordmarkCenter: Dp = if (wordmark == Wordmark.Rest) maxOf(WORDMARK_HIGHEST, record.y - WORDMARK_ABOVE_RECORD) else SETTINGS_BUTTON / 2

    /**
     * From the safe area's bottom to the box's. It follows the keyboard as it rises and falls, and a bar too low to
     * count as a keyboard lifts the box just clear of it rather than covering its text.
     */
    val boxPadding: Dp = maxOf(REST_GAP, keyboard + KEYBOARD_GAP)

    val boxBottom: Dp = screen.height - boxPadding

    /** Under the top row, or under the safe area's top where it hides. */
    val suggestionsTop: Dp = if (topRowShown) TOP_ROW else SUGGESTIONS_GAP

    /** At the default text size; at a larger one the box grows and the room shrinks with it. */
    val suggestionsBottom: Dp = boxBottom - BOX_HEIGHT - SUGGESTIONS_GAP

    val room: Dp get() = suggestionsBottom - suggestionsTop

    companion object {
        /** The box at the default text size: its 52 dp field, padded by 6 dp. */
        val BOX_HEIGHT = 64.dp
        val SETTINGS_BUTTON = 48.dp

        /** The Settings button and a gap under it. */
        val TOP_ROW = 56.dp
        val REST_GAP = 12.dp
        val KEYBOARD_GAP = 8.dp
        val SUGGESTIONS_GAP = 8.dp

        /** From the wordmark's middle at rest to the record's top, on the spec's iPhone (142 pt and 246 pt down). */
        private val WORDMARK_ABOVE_RECORD = 104.dp

        /** The wordmark's middle at rest at its highest: its 72 dp height ends 12 dp below the safe area's top. */
        private val WORDMARK_HIGHEST = 48.dp

        /**
         * Android's compact height, a phone's on its side. Measured on the safe area, not the window as Android's size
         * classes are, so a window up to a system bar taller than 480 dp still counts.
         */
        private val COMPACT_HEIGHT = 480.dp

        /** The record's widest and narrowest, and how much of the safe area above it stays clear for the wordmark. */
        private val RECORD_AT_MOST = 480.dp
        private val RECORD_AT_LEAST = 240.dp
        private val CLEAR_ABOVE_RECORD = 240.dp

        /** How far the record runs under the box at rest. */
        private val RECORD_UNDER_BOX = 24.dp

        /** The record at rest, which no keyboard moves: the box across its lower edge, a third of it past the right edge. */
        fun record(screen: Screen): Record {
            val bottom = screen.height - REST_GAP - BOX_HEIGHT + RECORD_UNDER_BOX
            val diameter = maxOf(RECORD_AT_LEAST, minOf(RECORD_AT_MOST, bottom - CLEAR_ABOVE_RECORD))
            return Record(x = screen.width - diameter * 0.7f, y = bottom - diameter, diameter = diameter)
        }

        /** The Suggestions as they are drawn, top to bottom: the best match last, next to the box. */
        fun <T> drawnUpward(bestFirst: List<T>): List<T> = bestFirst.asReversed()

        /**
         * TalkBack's traversal index for the row drawn at [drawnAt] of [count] in [drawnUpward]'s order, lower read
         * first: the best match first, going up from the box, against the order they are drawn in.
         */
        fun readingIndex(drawnAt: Int, count: Int): Float = (count - 1 - drawnAt).toFloat()
    }
}
