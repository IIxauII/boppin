package de.boppin

import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.emptyFlow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

private val LINK = ClaimedLink("Ab3dE9xZ", browserOnly = false)

/** A Claimed link on the first screen, on a phone, with animations off: the wait, the Receiver's Bop page and a refusal. */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h914dp-port")
class AClaimedLinkScreenTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val pastTheSlides = PastTheSlides()

    @get:Rule(order = 2)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val reads = mutableListOf<CompletableDeferred<PasteOutcome>>()

    private val box =
        PasteBox(
            CoroutineScope(Dispatchers.Unconfined),
            makeBop = { CompletableDeferred<PasteOutcome>().await() },
            liveBop = { _, _ -> emptyFlow() },
            readBop = { CompletableDeferred<PasteOutcome>().also { reads += it }.await() }
        )

    private fun showPasteScreen() =
        compose.setContent { BoppinTheme { PasteScreen(box, SettingsModel(RuntimeEnvironment.getApplication())) } }

    private fun open(savedMusicApp: MusicApp?) {
        showPasteScreen()
        compose.runOnIdle { box.open(LINK, savedMusicApp) }
        compose.waitForIdle()
    }

    private fun answer(path: String) {
        compose.runOnIdle { reads.last().complete(Answers.read(path)) }
        compose.waitForIdle()
    }

    private fun recordSays(): List<String>? =
        compose.onNodeWithTag("record").fetchSemanticsNode().config.getOrNull(SemanticsProperties.ContentDescription)

    /** "Opening in …" is told, never drawn (#358). */
    @Test
    fun withASavedMusicAppTheRecordWaitsAloneAndTellsAScreenReaderWhereItOpens() {
        open(MusicApp("deezer", "Deezer"))
        compose.onNode(hasText("Opening in", substring = true)).assertDoesNotExist()
        assertEquals(listOf("Opening in Deezer"), recordSays())
    }

    @Test
    fun withoutASavedMusicAppTheRecordWaitsAlone() {
        open(savedMusicApp = null)
        compose.onNode(hasText("Opening in", substring = true)).assertDoesNotExist()
        assertEquals(listOf("bopping"), recordSays())
    }

    /** The Claimed link's screen covers the first screen while it waits: a screen reader reads the record alone. */
    @Test
    fun whileItWaitsTheFirstScreenIsCovered() {
        open(savedMusicApp = null)
        compose.onNodeWithTag("paste-box").assertDoesNotExist()
        compose.onNode(hasTestTag("claimed-link")).assertIsDisplayed()
    }

    @Test
    fun theReceiverLandsOnTheBopPage() {
        open(savedMusicApp = null)
        answer("bop/answers/saved/v1/bops/read/known-bop.json")
        compose.waitUntilAtLeastOneExists(hasText("Never Gonna Give You Up"), 5_000)
        compose.onNode(hasTestTag("claimed-link")).assertDoesNotExist()
    }

    /** Open in boppin's text closes Settings and How to share as a Claimed link does. */
    @Test
    fun whatArrivesClosesSettingsAndHowToShare() {
        showPasteScreen()
        for (arrive in listOf(
            { box.open(LINK, savedMusicApp = null) },
            { box.arrived("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC") }
        )) {
            compose.onNodeWithContentDescription("Settings").performClick()
            compose.onNodeWithText("How to share").performClick()
            compose.onNodeWithText("Done").assertIsDisplayed()
            compose.runOnIdle { arrive() }
            compose.waitForIdle()
            compose.onNodeWithText("Done").assertDoesNotExist()
            compose.onNodeWithTag("record").assertIsDisplayed()
            compose.runOnIdle { box.back() }
            compose.waitForIdle()
        }
    }

    @Test
    fun aMissingBopEndsOnTheFirstScreenWithTheReasonAndItsHintAndNoTryAgain() {
        open(MusicApp("deezer", "Deezer"))
        answer("bop/answers/saved/v1/bops/read/no-such-bop.json")
        compose.waitUntilAtLeastOneExists(hasText("That boppin link doesn't exist any more.", substring = true), 5_000)
        compose.onNodeWithText("Paste a Spotify,", substring = true).assertIsDisplayed()
        compose.onNodeWithText("Try again").assertDoesNotExist()
        compose.onNode(hasTestTag("claimed-link")).assertDoesNotExist()
        compose.onNodeWithTag("paste-box").assertIsDisplayed()
        compose.onNodeWithTag("paste-box").assert(hasText(""))
    }

    @Test
    fun noConnectionOffersTryAgainWhichOpensTheLinkAgain() {
        open(savedMusicApp = null)
        compose.runOnIdle { reads.last().complete(PasteOutcome.Refused(Refusal.noConnection)) }
        compose.waitUntilAtLeastOneExists(hasText("Try again"), 5_000)
        compose.onNodeWithText("Try again").performClick()
        compose.waitUntilAtLeastOneExists(hasContentDescription("bopping"), 5_000)
        assertEquals(2, reads.size)
        compose.onNode(hasTestTag("refusal")).assertDoesNotExist()
    }

    @Test
    fun backDuringTheWaitEndsOnTheFirstScreenWithNoNote() {
        open(savedMusicApp = null)
        compose.runOnIdle { compose.activity.onBackPressedDispatcher.onBackPressed() }
        compose.waitForIdle()
        compose.onNodeWithTag("paste-box").assertIsDisplayed()
        compose.onNode(hasTestTag("refusal")).assertDoesNotExist()
        compose.onNode(hasTestTag("claimed-link")).assertDoesNotExist()
        assertTrue("boppin was left", !compose.activity.isFinishing)
    }
}
