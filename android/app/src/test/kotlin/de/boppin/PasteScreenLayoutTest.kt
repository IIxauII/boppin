package de.boppin

import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

// The safe areas, less the system's bars, of a 412 × 915 dp phone, a 360 × 640 dp one, the first on its side and a
// 1280 × 800 dp tablet.
private val phone = PasteScreenLayout.Screen(width = 412.dp, height = 839.dp)
private val smallPhone = PasteScreenLayout.Screen(width = 360.dp, height = 568.dp)
private val phoneOnItsSide = PasteScreenLayout.Screen(width = 863.dp, height = 388.dp)
private val tabletOnItsSide = PasteScreenLayout.Screen(width = 1280.dp, height = 752.dp)

private val fiveSuggestions = 56.dp * 5 + 14.dp

private fun assertRecord(x: Dp, y: Dp, diameter: Dp, record: PasteScreenLayout.Record) {
    assertEquals(x.value, record.x.value, 0.01f)
    assertEquals(y.value, record.y.value, 0.01f)
    assertEquals(diameter.value, record.diameter.value, 0.01f)
}

class PasteScreenLayoutTest {
    @Test
    fun atRestTheBoxSitsAtTheBottomAcrossTheRecordsLowerEdgeUnderTheWordmark() {
        val layout = PasteScreenLayout(phone, keyboard = 0.dp)
        assertFalse(layout.keyboardUp)
        assertEquals(12.dp, layout.boxPadding)
        assertEquals(827.dp, layout.boxBottom)
        assertEquals(PasteScreenLayout.Wordmark.Rest, layout.wordmark)
        assertEquals(220.dp, layout.wordmark.width)
        assertTrue(layout.topRowShown)
        assertRecord(x = 76.dp, y = 307.dp, diameter = 480.dp, layout.record)
        val boxTop = layout.boxBottom - PasteScreenLayout.BOX_HEIGHT
        assertTrue(
            "the box's top crosses the record",
            layout.record.y < boxTop && boxTop < layout.record.y + layout.record.diameter
        )
        assertTrue(
            "the record ends above the box's bottom",
            layout.record.y + layout.record.diameter < layout.boxBottom
        )
        assertEquals(142.dp, layout.wordmarkCenter)
        assertTrue("the wordmark is above the record", layout.wordmarkCenter + 36.dp < layout.record.y)
    }

    @Test
    fun atRestTheWordmarkRestsAtAFixedHeightBelowTheSafeAreasTop() {
        for (screen in listOf(phone, smallPhone, phoneOnItsSide, tabletOnItsSide)) {
            assertEquals(screen.toString(), 142.dp, PasteScreenLayout(screen, keyboard = 0.dp).wordmarkCenter)
        }
    }

    @Test
    fun duringAWaitTheWordmarkIsSmallInTheTopRowAndTheBoxAtItsRest() {
        val layout = PasteScreenLayout(phone, keyboard = 0.dp, waiting = true)
        assertEquals(PasteScreenLayout.Wordmark.TopRow, layout.wordmark)
        assertEquals(24.dp, layout.wordmarkCenter)
        assertEquals(12.dp, layout.boxPadding)
        assertEquals(PasteScreenLayout(phone, keyboard = 0.dp).record, layout.record)
    }

    @Test
    fun withTheKeyboardUpTheBoxRidesItWholeAndTheWordmarkShrinksIntoTheTopRow() {
        val layout = PasteScreenLayout(phone, keyboard = 280.dp)
        assertTrue(layout.keyboardUp)
        assertEquals(288.dp, layout.boxPadding)
        assertEquals(551.dp, layout.boxBottom)
        assertEquals(PasteScreenLayout.Wordmark.TopRow, layout.wordmark)
        assertEquals(110.dp, layout.wordmark.width)
        assertEquals(24.dp, layout.wordmarkCenter)
        assertEquals(56.dp, layout.suggestionsTop)
        assertEquals(479.dp, layout.suggestionsBottom)
        assertTrue("five Suggestions fit above the box", layout.room >= fiveSuggestions)
    }

    @Test
    fun theRecordStaysAtItsRestWhileTheKeyboardIsUp() {
        assertEquals(
            PasteScreenLayout(phone, keyboard = 0.dp).record,
            PasteScreenLayout(phone, keyboard = 280.dp).record
        )
    }

    @Test
    fun theBoxRisesAndFallsWithTheKeyboard() {
        val heights = (0..280 step 4).map { PasteScreenLayout(phone, keyboard = it.dp).boxPadding }
        assertEquals(heights.sorted(), heights)
        assertTrue(heights.zipWithNext().all { (lower, higher) -> higher - lower <= 4.dp })
    }

    @Test
    fun aHardwareKeyboardMovesNothingAndTheSuggestionsOpenAboveTheRestingBox() {
        val layout = PasteScreenLayout(phone, keyboard = 0.dp)
        assertEquals(PasteScreenLayout.Wordmark.Rest, layout.wordmark)
        assertEquals(12.dp, layout.boxPadding)
        assertEquals(56.dp, layout.suggestionsTop)
        assertEquals(827.dp - 64.dp - 8.dp, layout.suggestionsBottom)
        assertTrue(layout.room >= fiveSuggestions)
    }

    /** Beside a hardware keyboard some keyboards keep a word bar up, which Android reports as the IME's height (#305). */
    @Test
    fun aHardwareKeyboardsBarMovesNothing() {
        val layout = PasteScreenLayout(phone, keyboard = 48.dp, hardwareKeyboard = true)
        assertFalse(layout.keyboardUp)
        assertEquals(PasteScreenLayout.Wordmark.Rest, layout.wordmark)
        assertEquals(142.dp, layout.wordmarkCenter)
        assertEquals(12.dp, layout.boxPadding)
        assertEquals(827.dp - 64.dp - 8.dp, layout.suggestionsBottom)
        assertEquals(PasteScreenLayout(phone, keyboard = 0.dp).record, layout.record)
    }

    @Test
    fun withAHardwareKeyboardAKeyboardOnTheScreenStillCarriesTheBox() {
        val layout = PasteScreenLayout(phone, keyboard = 280.dp, hardwareKeyboard = true)
        assertTrue(layout.keyboardUp)
        assertEquals(288.dp, layout.boxPadding)
        assertEquals(PasteScreenLayout.Wordmark.TopRow, layout.wordmark)
    }

    @Test
    fun aKeyboardOnTheScreenCarriesTheBoxFromItsFirstFrames() {
        assertEquals(56.dp, PasteScreenLayout(phone, keyboard = 48.dp).boxPadding)
    }

    @Test
    fun whereFiveDontFitTheBoxStaysWholeAndTheSuggestionsGetTheRoomUnderTheTopRow() {
        val layout = PasteScreenLayout(smallPhone, keyboard = 250.dp)
        assertTrue(layout.keyboardUp)
        assertEquals(310.dp, layout.boxBottom)
        assertTrue(
            "the box is whole under the top row",
            layout.boxBottom - PasteScreenLayout.BOX_HEIGHT > layout.suggestionsTop
        )
        assertEquals(56.dp, layout.suggestionsTop)
        assertTrue("the Suggestions scroll", layout.room < fiveSuggestions)
        assertTrue("a Suggestion still shows whole", layout.room > 56.dp)
    }

    @Test
    fun onTheSmallPhoneTheRecordShrinksToStayUnderTheWordmark() {
        val layout = PasteScreenLayout(smallPhone, keyboard = 0.dp)
        assertRecord(x = 192.dp, y = 276.dp, diameter = 240.dp, layout.record)
        assertEquals(142.dp, layout.wordmarkCenter)
        assertTrue("the wordmark is above the record", layout.wordmarkCenter + 36.dp < layout.record.y)
    }

    @Test
    fun onItsSideTheTopRowHidesWhileTheKeyboardIsUp() {
        val typing = PasteScreenLayout(phoneOnItsSide, keyboard = 200.dp)
        assertTrue(typing.keyboardUp)
        assertEquals(PasteScreenLayout.Wordmark.Hidden, typing.wordmark)
        assertFalse(typing.topRowShown)
        assertEquals(8.dp, typing.suggestionsTop)
        assertTrue("the box and a Suggestion fit", typing.room > 56.dp)
        val resting = PasteScreenLayout(phoneOnItsSide, keyboard = 0.dp)
        assertTrue(resting.topRowShown)
        assertEquals(PasteScreenLayout.Wordmark.Rest, resting.wordmark)
    }

    @Test
    fun aTabletOnItsSideKeepsItsTopRowWhileTheKeyboardIsUp() {
        val typing = PasteScreenLayout(tabletOnItsSide, keyboard = 350.dp)
        assertTrue(typing.keyboardUp)
        assertEquals(PasteScreenLayout.Wordmark.TopRow, typing.wordmark)
        assertEquals(56.dp, typing.suggestionsTop)
    }

    @Test
    fun theSuggestionsAreDrawnUpwardTheBestMatchNextToTheBox() {
        assertEquals(
            listOf("third", "second", "best"),
            PasteScreenLayout.drawnUpward(listOf("best", "second", "third"))
        )
    }

    @Test
    fun talkBackReadsTheSuggestionsBestMatchFirstAgainstTheOrderTheyAreDrawnIn() {
        val drawn = PasteScreenLayout.drawnUpward(listOf("best", "second", "third", "fourth", "fifth"))
        val read = drawn.withIndex().sortedBy { PasteScreenLayout.readingIndex(it.index, drawn.size) }.map { it.value }
        assertEquals(listOf("best", "second", "third", "fourth", "fifth"), read)
    }
}
