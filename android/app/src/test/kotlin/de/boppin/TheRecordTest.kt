package de.boppin

import androidx.activity.BackEventCompat
import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.click
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isFocused
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpRect
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.emptyFlow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

private const val LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"

/** Where the record rests, waits and lands on a phone 411 dp wide (#305, "The record"; `RecordFlightTest` works out each place). */
internal object OnAPhone {
    /** At rest: 480 dp wide, its bottom 24 dp under the box's top, a third past the right edge. */
    val rest = DpRect(left = 75.dp, top = 382.dp, right = 555.dp, bottom = 862.dp)

    /** Waiting: the sleeve's 265 dp record, centred, 8 dp under the 56 dp top row. */
    val waiting = DpRect(left = 72.98.dp, top = 64.dp, right = 338.02.dp, bottom = 329.04.dp)
}

/** A paste's answer, given when the test says so. */
internal class HeldAnswers {
    val answers = mutableListOf<CompletableDeferred<PasteOutcome>>()

    fun box(): PasteBox = PasteBox(
        CoroutineScope(Dispatchers.Unconfined),
        makeBop = { CompletableDeferred<PasteOutcome>().also { answers += it }.await() },
        liveBop = { _, _ -> emptyFlow() }
    )

    fun answer(path: String) = answers.last().complete(Answers.paste(path))
}

internal fun assertNear(expected: DpRect, actual: DpRect, what: String) {
    val off =
        listOf(
            expected.left - actual.left,
            expected.top - actual.top,
            expected.right - actual.right,
            expected.bottom - actual.bottom
        )
    assertTrue("$what: $actual, expected $expected", off.all { it.value in -1f..1f })
}

/** With animations off, as Robolectric's tests have them elsewhere: each move is a fade, which the test's clock runs through. */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h914dp-port")
class TheRecordTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val pastTheSlides = PastTheSlides()

    @get:Rule(order = 2)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val held = HeldAnswers()
    private val box = held.box()

    private fun show() =
        compose.setContent { BoppinTheme { PasteScreen(box, SettingsModel(RuntimeEnvironment.getApplication())) } }

    private val records get() = compose.onAllNodesWithTag("record").fetchSemanticsNodes()

    /** The one record on the screen: the first screen's, or the Bop page's once it has taken over. */
    private val record: DpRect
        get() {
            assertEquals("records on the screen", 1, records.size)
            return compose.onNodeWithTag("record").getUnclippedBoundsInRoot()
        }

    private val wordmarkWidth: Dp get() = compose.onNodeWithTag("wordmark").getUnclippedBoundsInRoot().let {
        it.right - it.left
    }

    private fun paste() {
        compose.onNodeWithTag("paste-box").performTextInput(LINK)
        compose.waitForIdle()
    }

    private fun land() {
        paste()
        compose.runOnIdle { held.answer("bop/answers/saved/v1/bops/new-song.json") }
        compose.waitUntilAtLeastOneExists(hasText("Never Gonna Give You Up"), 5_000)
        compose.waitForIdle()
    }

    @Test
    fun atRestTheRecordRestsUnderTheBoxPastTheRightEdge() {
        show()
        assertNear(OnAPhone.rest, record, "the record")
    }

    @Test
    fun aWaitTakesTheRecordToTheMiddleJustUnderTheTopRowAndTheWordmarkIntoIt() {
        show()
        paste()
        assertNear(OnAPhone.waiting, record, "the record")
        assertTrue("the wordmark is small: $wordmarkWidth", (wordmarkWidth - 110.dp).value in -1f..1f)
    }

    /** The Bop page arrives around the record, which ends half out of its sleeve: one record, not a second one. */
    @Test
    fun theBopLandsTheRecordHalfOutOfTheSleeve() {
        show()
        land()
        val sleeve = compose.onNode(hasContentDescription("Cover of", substring = true)).getUnclippedBoundsInRoot()
        val side = sleeve.right - sleeve.left
        val expected =
            DpRect(
                left = sleeve.left + side * 0.03f + side * 0.94f * 0.26f,
                top = sleeve.top + side * 0.03f,
                right = 0.dp,
                bottom = 0.dp
            )
        val landed = record
        assertNear(
            expected.copy(right = expected.left + side * 0.94f, bottom = expected.top + side * 0.94f),
            landed,
            "the record"
        )
        compose.onNodeWithTag("paste-box").assertDoesNotExist()
    }

    @Test
    fun thePasteBoxStaysGreyedAndTakesNoFocusFromTheBopsComingUntilTheBopPageCoversIt() {
        show()
        paste()
        compose.mainClock.autoAdvance = false
        compose.runOnIdle { held.answer("bop/answers/saved/v1/bops/new-song.json") }
        compose.mainClock.advanceTimeByFrame()
        assertTrue("the bop came", box.state.value is PasteBox.State.Made)

        val pasteBox = compose.onNodeWithTag("paste-box")
        pasteBox.performTouchInput { click() }
        compose.mainClock.advanceTimeByFrame()
        pasteBox.assert(!isFocused()).assertIsNotEnabled().assert(hasText(LINK))
        val drawn = mutableListOf<TextLayoutResult>()
        pasteBox.performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(drawn) }
        assertEquals(Look.Colours.light.muted, drawn.single().layoutInput.style.color)
        compose.onNodeWithTag("clear").assertDoesNotExist()

        compose.mainClock.autoAdvance = true
        compose.waitForIdle()
        pasteBox.assertDoesNotExist()
    }

    @Test
    fun aRefusalTakesTheRecordBackToItsRestAndTheWordmarkGrowsBack() {
        show()
        paste()
        compose.runOnIdle { held.answer("paste/answers/saved/v1/bops/not-a-source-music-app.json") }
        compose.waitUntilAtLeastOneExists(hasText("Tidal links", substring = true), 5_000)
        assertNear(OnAPhone.rest, record, "the record")
        assertTrue("the wordmark is back at its rest: $wordmarkWidth", (wordmarkWidth - 220.dp).value in -1f..1f)
    }

    @Test
    fun backDuringAWaitTakesTheRecordBackToItsRest() {
        show()
        paste()
        compose.runOnIdle { compose.activity.onBackPressedDispatcher.onBackPressed() }
        compose.waitForIdle()
        assertNear(OnAPhone.rest, record, "the record")
    }

    @Test
    fun backFromTheBopPageLeadsToTheFirstScreenAtRestWithAnEmptyBox() {
        show()
        land()
        compose.runOnIdle { compose.activity.onBackPressedDispatcher.onBackPressed() }
        compose.waitForIdle()
        compose.onNode(hasText("Never Gonna Give You Up")).assertDoesNotExist()
        assertEquals(
            "",
            compose.onNodeWithTag("paste-box").fetchSemanticsNode().config[SemanticsProperties.EditableText].text
        )
        assertNear(OnAPhone.rest, record, "the record")
    }

    /** Nothing flies back out of the sleeve: from the first frame the record is at its rest and the box shows. */
    @Test
    fun backFromTheBopPageShowsTheFirstScreenAtRestFromTheFirstFrame() {
        show()
        land()
        compose.mainClock.autoAdvance = false
        compose.runOnIdle { compose.activity.onBackPressedDispatcher.onBackPressed() }
        compose.mainClock.advanceTimeByFrame()
        assertNear(OnAPhone.rest, record, "the record")
        compose.onNodeWithTag("paste-box").assertExists()
    }

    /** The first screen shows under the Bop page while the gesture runs, hidden from a screen reader, and goes if it is cancelled. */
    @Test
    fun thePredictiveBackGestureShowsTheFirstScreenUnderTheBopPage() {
        show()
        land()
        compose.onNodeWithTag("first-screen-behind").assertDoesNotExist()
        val dispatcher = compose.activity.onBackPressedDispatcher
        compose.runOnIdle {
            dispatcher.dispatchOnBackStarted(BackEventCompat(0f, 400f, 0f, BackEventCompat.EDGE_LEFT))
            dispatcher.dispatchOnBackProgressed(BackEventCompat(120f, 400f, 0.5f, BackEventCompat.EDGE_LEFT))
        }
        compose.waitForIdle()
        compose.onNodeWithTag("first-screen-behind").assertExists()
        compose.onNode(hasText("Never Gonna Give You Up")).assertExists()

        compose.runOnIdle { dispatcher.dispatchOnBackCancelled() }
        compose.waitForIdle()
        compose.onNodeWithTag("first-screen-behind").assertDoesNotExist()
        compose.onNode(hasText("Never Gonna Give You Up")).assertExists()

        compose.runOnIdle {
            dispatcher.dispatchOnBackStarted(BackEventCompat(0f, 400f, 0f, BackEventCompat.EDGE_LEFT))
            dispatcher.onBackPressed()
        }
        compose.waitForIdle()
        compose.onNode(hasText("Never Gonna Give You Up")).assertDoesNotExist()
        assertNear(OnAPhone.rest, record, "the record")
    }

    /**
     * With animations off the record doesn't turn where it waits: a turning record asks for a frame for ever, and the
     * test's clock, which runs until nothing asks for one, would never be idle.
     */
    @Test
    fun withAnimationsOffTheRecordStandsStillWhereItWaits() {
        show()
        paste()
        compose.waitForIdle()
        assertNear(OnAPhone.waiting, record, "the record")
    }

    /** No flight with animations off: on every frame the record is where it rests or where it waits, never between. */
    @Test
    fun withAnimationsOffTheRecordFadesFromItsRestToWhereItWaitsWithoutFlying() {
        show()
        compose.mainClock.autoAdvance = false
        compose.onNodeWithTag("paste-box").performTextInput(LINK)
        val seen = mutableListOf<DpRect>()
        repeat(30) {
            compose.mainClock.advanceTimeByFrame()
            seen += compose.onNodeWithTag("record").getUnclippedBoundsInRoot()
        }
        for (place in seen) {
            assertTrue(
                "the record at $place",
                listOf(OnAPhone.rest, OnAPhone.waiting).any {
                    (it.left - place.left).value in -1f..1f && (it.top - place.top).value in -1f..1f
                }
            )
        }
        assertNear(OnAPhone.waiting, seen.last(), "the record at the end")
    }
}

/**
 * The record carries the wait's words for a screen reader (#297), with animations on: it must not move while it carries
 * them, or TalkBack is sent a change every 100 ms. So it says them once it has arrived, and stays put while it says them.
 */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h914dp-port")
class TheFlyingRecordTest {
    @get:Rule(order = 0)
    val pastTheSlides = PastTheSlides()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun theRecordSaysTheWaitOnceItHasArrivedAndStaysPutWhileItSaysIt() {
        val box =
            PasteBox(
                CoroutineScope(Dispatchers.Unconfined),
                makeBop = { awaitCancellation() },
                liveBop = { _, _ -> emptyFlow() }
            )
        // The record turns for ever: the test's clock moves only when told.
        compose.mainClock.autoAdvance = false
        compose.setContent { BoppinTheme { PasteScreen(box, SettingsModel(RuntimeEnvironment.getApplication())) } }
        compose.mainClock.advanceTimeBy(2_000)
        compose.runOnIdle { box.changed(LINK) }
        val frames = mutableListOf<Pair<DpRect, String?>>()
        repeat(60) {
            compose.mainClock.advanceTimeByFrame()
            val node = compose.onNodeWithTag("record").fetchSemanticsNode()
            assertEquals(LiveRegionMode.Polite, node.config.getOrNull(SemanticsProperties.LiveRegion))
            frames +=
                compose.onNodeWithTag("record").getUnclippedBoundsInRoot() to
                node.config.getOrNull(SemanticsProperties.ContentDescription)?.single()
        }
        assertTrue(
            "it flies: ${frames.map { it.first.top }.distinct().size} places",
            frames.map { it.first }.distinct().size > 10
        )
        val saying = frames.filter { it.second != null }
        assertTrue("it says the wait", saying.isNotEmpty())
        assertEquals(
            "said from its first frame on",
            frames.indexOfFirst { it.second != null },
            frames.size - saying.size
        )
        assertEquals(setOf("bopping"), saying.map { it.second }.toSet())
        assertEquals("one place while it says the wait", 1, saying.map { it.first }.distinct().size)
        assertNear(OnAPhone.waiting, saying.first().first, "where it says it")
    }
}
