package de.boppin

import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** Places are measured in the safe area, and `keyboard` is the IME's height over that area's bottom. */
class PasteScreenLayout(screen: Screen, keyboard: Dp, waiting: Boolean = false, hardwareKeyboard: Boolean = false) {
    data class Screen(val width: Dp, val height: Dp)

    enum class Wordmark(val width: Dp) {
        Rest(Look.Measures.wordmarkAtRest),
        TopRow(Look.Measures.wordmarkInTopRow),
        Hidden(Look.Measures.wordmarkInTopRow)
    }

    data class Record(val x: Dp, val y: Dp, val diameter: Dp)

    /**
     * Not `keyboard > 0`: with a hardware keyboard attached, some keyboards keep a low bar up, and Android reports it
     * as the IME's height.
     */
    val keyboardUp: Boolean = keyboard > REST_GAP + BOX_HEIGHT

    val wordmark: Wordmark =
        when {
            !keyboardUp -> if (waiting) Wordmark.TopRow else Wordmark.Rest
            screen.width > screen.height && screen.height < COMPACT_HEIGHT -> Wordmark.Hidden
            else -> Wordmark.TopRow
        }

    val topRowShown: Boolean get() = wordmark != Wordmark.Hidden

    val record: Record = record(screen)

    val wordmarkCenter: Dp = if (wordmark == Wordmark.Rest) Look.Measures.wordmarkAtRestPlace else SETTINGS_BUTTON / 2

    val boxPadding: Dp = if (hardwareKeyboard && !keyboardUp) REST_GAP else maxOf(REST_GAP, keyboard + KEYBOARD_GAP)

    val boxBottom: Dp = screen.height - boxPadding

    val suggestionsTop: Dp = if (topRowShown) TOP_ROW else SUGGESTIONS_GAP

    val suggestionsBottom: Dp = boxBottom - BOX_HEIGHT - SUGGESTIONS_GAP

    val room: Dp get() = suggestionsBottom - suggestionsTop

    companion object {
        /** Only at the default text size: at a larger one the box grows. */
        val BOX_HEIGHT = Look.Measures.pasteBoxHeight
        val SETTINGS_BUTTON = Look.Measures.settingsButton

        val TOP_ROW = Look.Measures.topRow
        val REST_GAP = Look.Measures.restGap
        val KEYBOARD_GAP = Look.Measures.keyboardGap
        val SUGGESTIONS_GAP = Look.Measures.suggestionsGap

        /** Android's compact height, but of the safe area, so a window up to a system bar taller still counts. */
        private val COMPACT_HEIGHT = 480.dp

        private val RECORD_AT_MOST = Look.Measures.recordAtRestMost
        private val RECORD_AT_LEAST = Look.Measures.recordAtRestLeast
        private val CLEAR_ABOVE_RECORD = Look.Measures.recordAtRestClearAbove
        private val RECORD_UNDER_BOX = Look.Measures.recordUnderBox

        fun record(screen: Screen): Record {
            val bottom = screen.height - REST_GAP - BOX_HEIGHT + RECORD_UNDER_BOX
            val diameter = maxOf(RECORD_AT_LEAST, minOf(RECORD_AT_MOST, bottom - CLEAR_ABOVE_RECORD))
            return Record(
                x = screen.width - diameter * Look.Measures.recordAtRestShown,
                y = bottom - diameter,
                diameter = diameter
            )
        }

        fun <T> drawnUpward(bestFirst: List<T>): List<T> = bestFirst.asReversed()

        /** TalkBack reads the lowest index first, which is the best match, drawn last. */
        fun readingIndex(drawnAt: Int, count: Int): Float = (count - 1 - drawnAt).toFloat()
    }
}
