package de.boppin

import android.provider.Settings
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpRect
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.emptyFlow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.ExternalResource
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

private const val NEW_SONG = "bop/answers/saved/v1/bops/new-song.json"
private const val UNKNOWN_MUSIC_APP = "bop/answers/by-hand/v1/bops/unknown-music-app.json"
private const val LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"

/** The turning record would never let Compose be idle, and only a rule stops it before the boppin app starts. */
class AnimationsOff : ExternalResource() {
    override fun before() {
        Settings.Global.putFloat(
            RuntimeEnvironment.getApplication().contentResolver,
            Settings.Global.ANIMATOR_DURATION_SCALE,
            0f
        )
    }
}

class PastTheSlides : ExternalResource() {
    override fun before() {
        val app = RuntimeEnvironment.getApplication()
        FirstOpen(app, SavedMusicApp(app)).slidesOpened()
    }
}

internal fun ComposeContentTestRule.showPasteScreen(box: PasteBox) {
    val settings = SettingsModel(RuntimeEnvironment.getApplication())
    setContent { BoppinTheme { PasteScreen(box, settings) } }
}

@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w1280dp-h800dp")
class LargeWindowsTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val pastTheSlides = PastTheSlides()

    @get:Rule(order = 2)
    val compose = createComposeRule()

    private var width by mutableStateOf(400.dp)

    private fun inWindow(content: @Composable () -> Unit): @Composable () -> Unit =
        { BoppinTheme { Box(Modifier.size(width, 800.dp)) { content() } } }

    private fun StateRestorationTester.widen() {
        width = 1000.dp
        emulateSavedInstanceStateRestore()
    }

    private fun bopPageAt(width: Dp) {
        this.width = width
        val bop = Answers.bop(NEW_SONG)
        compose.setContent(
            inWindow { BopPage(bop, maker = true, saved = null, openHowToShare = {}, opened = {}, bottom = {}) }
        )
    }

    private val cover
        get() = compose.onNodeWithContentDescription("Cover of Whenever You Need Somebody").getUnclippedBoundsInRoot()
    private val title get() = compose.onNodeWithText("Never Gonna Give You Up").getUnclippedBoundsInRoot()

    @Test
    fun from880dpWideTheTitleStandsBesideTheCover() {
        bopPageAt(880.dp)
        assertTrue("title at ${title.left}, cover ending at ${cover.right}", title.left >= cover.right)
        assertTrue("title at ${title.top}, cover ending at ${cover.bottom}", title.top < cover.bottom)
    }

    @Test
    fun narrowerTheTitleIsUnderTheCover() {
        bopPageAt(879.dp)
        assertTrue("title at ${title.top}, cover ending at ${cover.bottom}", title.top >= cover.bottom)
    }

    @Test
    @Config(sdk = [32])
    fun tappingTheSleeveShowsCopiedCenteredBelowTheSleeveBeforeAndroid13() {
        bopPageAt(400.dp)
        compose.waitForIdle()
        compose.mainClock.autoAdvance = false
        compose.onNodeWithContentDescription("Cover of Whenever You Need Somebody").performClick()
        compose.mainClock.advanceTimeBy(Look.Times.copiedIn.toLong() + 100L)
        val sleeve = cover
        val copied = compose.onNodeWithText("Copied").getUnclippedBoundsInRoot()
        assertTrue("copied at ${copied.top}, sleeve ending at ${sleeve.bottom}", copied.top >= sleeve.bottom)
        assertEquals(Look.Measures.copiedBelowSleeve.value, (copied.top - sleeve.bottom).value, 1f)
        assertEquals(((sleeve.left + sleeve.right) / 2).value, ((copied.left + copied.right) / 2).value, 1f)
    }

    @Test
    @Config(sdk = [33])
    fun tappingTheSleeveShowsNoCopiedBubbleFromAndroid13() {
        bopPageAt(400.dp)
        compose.waitForIdle()
        compose.mainClock.autoAdvance = false
        compose.onNodeWithContentDescription("Cover of Whenever You Need Somebody").performClick()
        compose.mainClock.advanceTimeBy(Look.Times.copiedIn.toLong() + 100L)
        compose.onNodeWithText("Copied").assertDoesNotExist()
    }

    @Test
    fun theMarksInMoreAppsStartInLineWithTheMusicAppsMarksAboveEachOverTheOneBefore() {
        bopPageAt(400.dp)
        val marks = compose.onAllNodesWithTag("mark", useUnmergedTree = true)
        val places = List(marks.fetchSemanticsNodes().size) { marks[it].getUnclippedBoundsInRoot() }
        val (above, stacked) = places.partition { it.top < places.last().top }
        val step = Look.Measures.moreAppsMark - Look.Measures.moreAppsMarkOverlap
        assertTrue("${stacked.size} marks in More apps", stacked.size > 1)
        stacked.forEachIndexed { index, mark ->
            val expected = above.first().left + Look.Measures.moreAppsStackInset + step * index
            assertEquals("mark $index's left", expected.value, mark.left.value, 1f)
            assertEquals("mark $index's width", Look.Measures.moreAppsMark.value, (mark.right - mark.left).value, 1f)
        }
    }

    @Test
    fun moreAppsStaysOpenWhenTheWindowWidensIntoTwoColumns() {
        val restoration = StateRestorationTester(compose)
        val bop = Answers.bop(UNKNOWN_MUSIC_APP)
        restoration.setContent(
            inWindow { BopPage(bop, maker = true, saved = null, openHowToShare = {}, opened = {}, bottom = {}) }
        )
        compose.onNodeWithText("More apps").performScrollTo().performClick()
        compose.onNode(hasContentDescription("Open in Deezer")).performScrollTo().assertIsDisplayed()

        restoration.widen()

        compose.onNode(hasContentDescription("Open in Deezer")).performScrollTo().assertIsDisplayed()
    }

    @Test
    fun theBopPageStaysWhenTheWindowWidens() {
        val restoration = StateRestorationTester(compose)
        val bop = Answers.bop(NEW_SONG)
        val box =
            PasteBox(
                CoroutineScope(Dispatchers.Unconfined),
                makeBop = { PasteOutcome.Made(bop, looking = false) },
                liveBop = { _, _ -> emptyFlow() }
            )
        val settings = SettingsModel(RuntimeEnvironment.getApplication())
        restoration.setContent(inWindow { PasteScreen(box, settings) })
        compose.onNodeWithTag("paste-box").performTextInput(LINK)
        compose.onNodeWithText("Never Gonna Give You Up").assertIsDisplayed()

        restoration.widen()

        compose.onNodeWithText("Never Gonna Give You Up").assertIsDisplayed()
    }

    private fun pasteIn1280dp(): HeldAnswers {
        width = 1280.dp
        val held = HeldAnswers()
        val box = held.box()
        val settings = SettingsModel(RuntimeEnvironment.getApplication())
        compose.setContent(inWindow { PasteScreen(box, settings) })
        compose.onNodeWithTag("paste-box").performTextInput(LINK)
        compose.waitForIdle()
        return held
    }

    private val record get() = compose.onNodeWithTag("record").getUnclippedBoundsInRoot()

    @Test
    fun inTwoColumnsTheRecordWaitsInTheMiddleOfTheWindow() {
        pasteIn1280dp()
        assertNear(DpRect(left = 452.dp, top = 197.dp, right = 828.dp, bottom = 573.dp), record, "the record")
    }

    @Test
    fun inTwoColumnsTheRecordLandsHalfOutOfTheSleeveToItsLeft() {
        val held = pasteIn1280dp()
        compose.runOnIdle { held.answer(NEW_SONG) }
        compose.waitUntilAtLeastOneExists(hasText("Never Gonna Give You Up"), 5_000)
        compose.waitForIdle()
        val sleeve = cover
        assertNear(
            DpRect(left = 165.dp, top = sleeve.top, right = 565.dp, bottom = sleeve.top + 400.dp),
            sleeve,
            "the sleeve"
        )
        assertNear(
            DpRect(left = 274.76.dp, top = sleeve.top + 12.dp, right = 650.76.dp, bottom = sleeve.top + 388.dp),
            record,
            "the record"
        )
        assertTrue("one record", compose.onAllNodesWithTag("record").fetchSemanticsNodes().size == 1)
    }
}

@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h914dp-port")
class TurningTheWindowTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val pastTheSlides = PastTheSlides()

    @get:Rule(order = 2)
    val compose = createAndroidComposeRule<MainActivity>()

    @Test
    fun whatWasTypedStaysWhenThePhoneTurns() {
        compose.onNodeWithTag("paste-box").performTextInput("never gonna give")
        val before = compose.activity

        RuntimeEnvironment.setQualifiers("w914dp-h411dp-land")
        compose.activityRule.scenario.recreate()

        assertNotSame(before, compose.activity)
        assertEquals(914, compose.activity.resources.configuration.screenWidthDp)
        compose.onNodeWithTag("paste-box").assert(hasText("never gonna give"))
    }
}
