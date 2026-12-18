package de.boppin

import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Where the first screen puts the Paste box, the wordmark, the record and the Suggestions, for a keyboard on the
 * screen, a hardware keyboard or none. Places are in dp down from the top of the safe area: the screen inside the
 * system bars and the display cutout, with no keyboard. The sizes are boppin's look (`Look.Measures`).
 *
 * At rest the box sits at the bottom across the record's lower edge. A keyboard on the screen carries the box, whole,
 * just above it, and the wordmark shrinks into the top row beside the Settings button, or with the phone on its side
 * hides with the top row. The record stays at its rest. The Suggestions, a Song search's note or a refusal's note get
 * the room between the top row and the box, and scroll there where they don't fit. During a wait the box is at its rest
 * and the wordmark small in the top row, while the record waits in the middle ([RecordFlight]).
 *
 * `keyboard` is the IME's height over the safe area's bottom. With a `hardwareKeyboard` attached, Android still reports
 * the bar some keyboards keep up beside it as the IME's height; nothing moves for it (#305).
 */
class PasteScreenLayout(screen: Screen, keyboard: Dp, waiting: Boolean = false, hardwareKeyboard: Boolean = false) {
    /** The safe area with no keyboard. */
    data class Screen(val width: Dp, val height: Dp)

    enum class Wordmark(val width: Dp) {
        /** Above the record. */
        Rest(Look.Measures.wordmarkAtRest),

        /** Beside the Settings button, while the keyboard is up or a wait runs. */
        TopRow(Look.Measures.wordmarkInTopRow),
        Hidden(Look.Measures.wordmarkInTopRow)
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

    /** At rest a fixed height below the safe area's top, as on iOS. */
    val wordmarkCenter: Dp = if (wordmark == Wordmark.Rest) Look.Measures.wordmarkAtRestPlace else SETTINGS_BUTTON / 2

    /**
     * From the safe area's bottom to the box's. It follows the keyboard on the screen as it rises and falls, a frame at
     * a time; a hardware keyboard's bar leaves it at its rest, under the bar.
     */
    val boxPadding: Dp = if (hardwareKeyboard && !keyboardUp) REST_GAP else maxOf(REST_GAP, keyboard + KEYBOARD_GAP)

    val boxBottom: Dp = screen.height - boxPadding

    /** Under the top row, or under the safe area's top where it hides. */
    val suggestionsTop: Dp = if (topRowShown) TOP_ROW else SUGGESTIONS_GAP

    /** At the default text size; at a larger one the box grows and the room shrinks with it. */
    val suggestionsBottom: Dp = boxBottom - BOX_HEIGHT - SUGGESTIONS_GAP

    val room: Dp get() = suggestionsBottom - suggestionsTop

    companion object {
        /** The box at the default text size: its field and its padding. */
        val BOX_HEIGHT = Look.Measures.pasteBoxHeight
        val SETTINGS_BUTTON = Look.Measures.settingsButton

        /** The Settings button and a gap under it. */
        val TOP_ROW = Look.Measures.topRow
        val REST_GAP = Look.Measures.restGap
        val KEYBOARD_GAP = Look.Measures.keyboardGap
        val SUGGESTIONS_GAP = Look.Measures.suggestionsGap

        /**
         * Android's compact height, a phone's on its side. Measured on the safe area, not the window as Android's size
         * classes are, so a window up to a system bar taller than 480 dp still counts.
         */
        private val COMPACT_HEIGHT = 480.dp

        private val RECORD_AT_MOST = Look.Measures.recordAtRestMost
        private val RECORD_AT_LEAST = Look.Measures.recordAtRestLeast
        private val CLEAR_ABOVE_RECORD = Look.Measures.recordAtRestClearAbove
        private val RECORD_UNDER_BOX = Look.Measures.recordUnderBox

        /** The record at rest, which no keyboard moves: the box across its lower edge, a third of it past the right edge. */
        fun record(screen: Screen): Record {
            val bottom = screen.height - REST_GAP - BOX_HEIGHT + RECORD_UNDER_BOX
            val diameter = maxOf(RECORD_AT_LEAST, minOf(RECORD_AT_MOST, bottom - CLEAR_ABOVE_RECORD))
            return Record(
                x = screen.width - diameter * Look.Measures.recordAtRestShown,
                y = bottom - diameter,
                diameter = diameter
            )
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
