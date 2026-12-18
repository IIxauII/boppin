package de.boppin

import android.view.ViewGroup
import androidx.activity.ComponentActivity
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpRect
import androidx.compose.ui.unit.dp
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import kotlin.math.roundToInt
import kotlin.math.sqrt
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

private const val NEW_SONG = "bop/answers/saved/v1/bops/new-song.json"
private const val NOT_A_SOURCE_MUSIC_APP = "paste/answers/saved/v1/bops/not-a-source-music-app.json"
private const val LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"

/** The Suggestions for "blinding" (`suggestions/words.json`), each by its artist, best match first. */
private val ARTISTS = listOf("The Weeknd", "Emily Dawn", "Tebey", "Victoria Voss", "Loi")

/**
 * Where the first screen puts the Paste box, the wordmark and the Suggestions, on a phone. Robolectric shows no
 * keyboard: with none on the screen the screen is as with a hardware keyboard, and a keyboard on the screen is
 * stood in for by handing the screen the insets Android hands it when one rises.
 */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h914dp-port")
class PasteScreenTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val pastTheSlides = PastTheSlides()

    @get:Rule(order = 2)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private fun showPasteScreen(pasting: String = NEW_SONG) {
        val box =
            PasteBox(
                CoroutineScope(Dispatchers.Unconfined),
                makeBop = { Answers.paste(pasting) },
                liveBop = { _, _ -> emptyFlow() },
                suggest = { Answers.suggestions("words.json") }
            )
        compose.setContent { BoppinTheme { PasteScreen(box, SettingsModel(RuntimeEnvironment.getApplication())) } }
    }

    private fun typeWords() {
        compose.onNodeWithTag("paste-box").performTextInput("blinding")
        compose.waitUntilAtLeastOneExists(hasText(ARTISTS.last(), substring = true), 5_000)
    }

    /** Raises a keyboard [height] tall over the bottom of the screen. */
    private fun keyboardUp(height: Dp) {
        compose.runOnUiThread {
            val content = compose.activity.findViewById<ViewGroup>(android.R.id.content)
            val pixels = (height.value * content.resources.displayMetrics.density).roundToInt()
            val insets =
                WindowInsetsCompat
                    .Builder()
                    .setInsets(WindowInsetsCompat.Type.ime(), Insets.of(0, 0, 0, pixels))
                    .setVisible(WindowInsetsCompat.Type.ime(), true)
                    .build()
            ViewCompat.dispatchApplyWindowInsets(content.getChildAt(0), insets)
        }
        compose.waitForIdle()
    }

    private val screen: DpRect get() = compose.onRoot().getUnclippedBoundsInRoot()

    /** The box, around the field the tag is on: 6 dp of padding on every side. */
    private val box: DpRect
        get() {
            val field = compose.onNodeWithTag("paste-box").getUnclippedBoundsInRoot()
            return DpRect(field.left - 6.dp, field.top - 6.dp, field.right + 6.dp, field.bottom + 6.dp)
        }

    private val wordmark: DpRect get() = compose.onNodeWithTag("wordmark").getUnclippedBoundsInRoot()

    private fun suggestion(artist: String): SemanticsNodeInteraction = compose.onNode(hasText(artist, substring = true))

    private fun assertNear(expected: Dp, actual: Dp, what: String) =
        assertTrue("$what: $actual, expected $expected", (expected - actual).value in -1f..1f)

    @Test
    fun atRestTheBoxSitsAtTheBottomUnderTheWordmark() {
        showPasteScreen()
        assertNear(screen.bottom - 12.dp, box.bottom, "the box's bottom")
        assertNear(220.dp, wordmark.right - wordmark.left, "the wordmark's width")
        assertTrue("the wordmark above the box", wordmark.bottom < box.top)
    }

    /** As with a hardware keyboard: nothing moves, and the Suggestions open above the resting box. */
    @Test
    fun withNoKeyboardOnTheScreenTheSuggestionsOpenAboveTheRestingBox() {
        showPasteScreen()
        typeWords()
        assertNear(screen.bottom - 12.dp, box.bottom, "the box's bottom")
        assertNear(220.dp, wordmark.right - wordmark.left, "the wordmark's width")
        val best = suggestion(ARTISTS.first()).getUnclippedBoundsInRoot()
        assertTrue(
            "the best match, ending at ${best.bottom}, is above the box at ${box.top}",
            best.bottom <= box.top - 8.dp
        )
    }

    @Test
    fun withTheKeyboardUpTheBoxRidesItAndTheWordmarkShrinksIntoTheTopRow() {
        showPasteScreen()
        keyboardUp(300.dp)
        assertNear(screen.bottom - 300.dp - 8.dp, box.bottom, "the box's bottom")
        assertNear(110.dp, wordmark.right - wordmark.left, "the wordmark's width")
        assertNear(24.dp, (wordmark.top + wordmark.bottom) / 2, "the wordmark's middle")
        typeWords()
        for (artist in ARTISTS) {
            val row = suggestion(artist).getUnclippedBoundsInRoot()
            assertTrue(
                "$artist, from ${row.top} to ${row.bottom}, is between the top row and the box",
                row.top >= 56.dp && row.bottom <= box.top
            )
        }
    }

    @Test
    fun theSuggestionsGoUpFromTheBoxTheBestMatchNextToIt() {
        showPasteScreen()
        keyboardUp(300.dp)
        typeWords()
        val tops = ARTISTS.map { suggestion(it).getUnclippedBoundsInRoot().top }
        assertEquals("best match lowest", tops.sortedDescending(), tops)
    }

    @Test
    fun talkBackReadsTheSuggestionsBestMatchFirst() {
        showPasteScreen()
        typeWords()
        val read =
            ARTISTS.sortedBy {
                suggestion(it).fetchSemanticsNode().config.getOrNull(SemanticsProperties.TraversalIndex) ?: 0f
            }
        assertEquals(ARTISTS, read)
    }

    @Test
    fun aRefusalShowsInTheNoteJustAboveTheBoxAtItsWidth() {
        showPasteScreen(pasting = NOT_A_SOURCE_MUSIC_APP)
        compose.onNodeWithTag("paste-box").performTextInput(LINK)
        compose.waitUntilAtLeastOneExists(hasText("Tidal links", substring = true), 5_000)
        val note = compose.onNodeWithTag("refusal").getUnclippedBoundsInRoot()
        assertTrue("the note, ending at ${note.bottom}, is above the box at ${box.top}", note.bottom <= box.top - 8.dp)
        assertTrue(
            "the note, from ${note.left} to ${note.right}, is within the box's width",
            note.left >= box.left && note.right <= box.right
        )
        assertNear(220.dp, wordmark.right - wordmark.left, "the wordmark's width")
    }

    /** A Paste box whose pastes are never answered, on the test's own clock. */
    private fun showAWaitThatNeverEnds(): Pair<PasteBox, TestScope> {
        val clock = TestScope()
        val box = PasteBox(clock, makeBop = { awaitCancellation() }, liveBop = { _, _ -> emptyFlow() })
        compose.setContent { BoppinTheme { PasteScreen(box, SettingsModel(RuntimeEnvironment.getApplication())) } }
        return box to clock
    }

    /**
     * The record carries the wait's words for a screen reader (#297): it is always a polite live region, and only its
     * description comes and goes. Its tap stays hidden, and it is no image.
     */
    @Test
    fun theRecordTellsAScreenReaderAboutTheWait() {
        val (box, clock) = showAWaitThatNeverEnds()
        val record = { compose.onNodeWithTag("record").fetchSemanticsNode().config }

        fun says(): List<String>? = record().getOrNull(SemanticsProperties.ContentDescription)

        assertEquals(LiveRegionMode.Polite, record().getOrNull(SemanticsProperties.LiveRegion))
        assertEquals(null, says())
        assertFalse("the record's tap is hidden", SemanticsActions.OnClick in record())
        assertEquals(null, record().getOrNull(SemanticsProperties.Role))

        compose.runOnIdle { box.changed(LINK) }
        clock.runCurrent()
        compose.waitForIdle()
        assertEquals(listOf("bopping"), says())
        assertEquals(LiveRegionMode.Polite, record().getOrNull(SemanticsProperties.LiveRegion))

        clock.advanceTimeBy(2.seconds)
        clock.runCurrent()
        compose.waitForIdle()
        assertEquals(listOf("A music app is taking a while."), says())

        compose.runOnIdle { box.back() }
        compose.waitForIdle()
        assertEquals(null, says())
        assertEquals(LiveRegionMode.Polite, record().getOrNull(SemanticsProperties.LiveRegion))
    }

    /** No words on the screen while it waits: the box holds the paste, read-only. The system's Back stops it in boppin. */
    @Test
    fun aWaitShowsNoWordsAndBackStopsItWithoutLeavingBoppin() {
        val (box, clock) = showAWaitThatNeverEnds()
        compose.runOnIdle { box.changed(LINK) }
        clock.runCurrent()
        compose.waitForIdle()
        compose.onNode(hasText("bopping", substring = true)).assertDoesNotExist()
        compose.onNodeWithTag("paste-box").assert(SemanticsMatcher.expectValue(SemanticsProperties.IsEditable, false))

        compose.runOnIdle { compose.activity.onBackPressedDispatcher.onBackPressed() }
        compose.waitForIdle()
        assertFalse("boppin was left", compose.activity.isFinishing)
        assertEquals(PasteBox.State.Ready, box.state.value)
        compose.onNodeWithTag("paste-box").assert(hasText(LINK))
    }

    /** A screen reader still hears what the box is for once it holds text and its placeholder is gone. */
    @Test
    fun theBoxKeepsItsNameWhileItHoldsText() {
        showPasteScreen()
        typeWords()
        val name = compose.activity.getString(R.string.pasteBoxPlaceholder)
        compose.onNodeWithTag("paste-box").assert(SemanticsMatcher.expectValue(SemanticsProperties.HintText, name))
    }

    @Test
    fun theClearButtonShowsOnceTheBoxHoldsTextAndEmptiesIt() {
        showPasteScreen()
        compose.onNodeWithTag("clear").assertDoesNotExist()
        typeWords()
        compose.onNodeWithTag("clear").assert(hasContentDescription("Clear")).performClick()
        compose.waitForIdle()
        compose.onNodeWithTag("paste-box").assert(hasText(""))
        compose.onNodeWithTag("clear").assertDoesNotExist()
        compose.onNode(hasText(ARTISTS.first(), substring = true)).assertDoesNotExist()
    }

    /** Its picture, as no test of its place or name would notice another cross. */
    @Test
    @Config(qualifiers = "+xxhdpi")
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    fun theClearButtonsCrossIsTheLooks() {
        showPasteScreen()
        typeWords()
        val button = compose.onNodeWithTag("clear")
        val bounds = button.getUnclippedBoundsInRoot()
        assertNear(Look.Measures.clearButton, bounds.right - bounds.left, "the clear button's width")
        assertNear(Look.Measures.clearButton, bounds.bottom - bounds.top, "the clear button's height")

        val picture = button.captureToImage()
        val pixels = picture.toPixelMap()
        val drawn =
            (0 until picture.width).flatMap { x -> (0 until picture.height).map { y -> x to y } }.filter { (x, y) ->
                pixels[x, y] == Look.Colours.light.clearGlyph
            }
        val across = Look.Measures.clearGlyph - Look.Measures.clearGlyphInset * 2 + Look.Measures.clearGlyphStroke
        for (places in listOf(drawn.map { it.first }, drawn.map { it.second })) {
            with(compose.density) {
                assertNear(across, (places.max() - places.min()).toDp(), "the cross, from end to end")
            }
        }
        // A row through the cross between its middle and its ends cuts both strokes, each at 45°.
        val row =
            (picture.height / 2 + with(compose.density) { 3.dp.roundToPx() }).let { y ->
                drawn.count { it.second == y }
            }
        with(compose.density) { assertNear(Look.Measures.clearGlyphStroke * 2 * sqrt(2f), row.toDp(), "the strokes") }
    }

    @Test
    fun theClearButtonIsHiddenDuringAWait() {
        val (box, clock) = showAWaitThatNeverEnds()
        compose.runOnIdle { box.changed(LINK) }
        clock.runCurrent()
        compose.waitForIdle()
        compose.onNodeWithTag("clear").assertDoesNotExist()
    }

    /** No answer has no sentence: Try again shows alone, and a screen reader is told it as it shows. */
    @Test
    fun noAnswerShowsTryAgainAlone() {
        val noAnswer =
            PasteBox(
                CoroutineScope(Dispatchers.Unconfined),
                makeBop = { PasteOutcome.Refused(Refusal.noConnection) },
                liveBop = { _, _ -> emptyFlow() }
            )
        compose.setContent { BoppinTheme { PasteScreen(noAnswer, SettingsModel(RuntimeEnvironment.getApplication())) } }
        compose.onNodeWithTag("paste-box").performTextInput(LINK)
        compose.waitUntilAtLeastOneExists(hasTestTag("try-again"), 5_000)
        compose.onNodeWithTag("refusal").assertDoesNotExist()
        compose.onNodeWithTag("try-again").assert(
            SemanticsMatcher.expectValue(SemanticsProperties.LiveRegion, LiveRegionMode.Polite)
        )
        val note = compose.onNodeWithTag("try-again").getUnclippedBoundsInRoot()
        assertTrue("Try again, ending at ${note.bottom}, is above the box at ${box.top}", note.bottom <= box.top - 8.dp)
    }
}
