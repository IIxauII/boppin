package de.boppin

import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import kotlinx.coroutines.CompletableDeferred
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ShareCardTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var closed = 0
    private var triedAgain = 0
    private var state by mutableStateOf<ShareEntry.State>(ShareEntry.State.Waiting(takingAWhile = false))

    private val anyText = SemanticsMatcher.keyIsDefined(SemanticsProperties.Text)

    private fun show(shows: ShareEntry.State) {
        state = shows
        compose.setContent {
            BoppinTheme {
                ShareCard(
                    state = state,
                    tryAgain = { triedAgain++ },
                    close = { closed++ }
                )
            }
        }
    }

    @Test
    fun theWaitShowsTheRecordAndCloseAndNoWords() {
        show(ShareEntry.State.Waiting(takingAWhile = false))
        compose.onNodeWithTag("record").assert(hasContentDescription("bopping"))
        compose.onNodeWithContentDescription("Close").performClick()
        assertEquals(1, closed)
        compose.onAllNodes(anyText).assertCountEquals(0)
    }

    @Test
    fun theWaitForTheSavedMusicAppShowsNoWordsEitherAndTellsAScreenReaderWhereItOpens() {
        compose.setContent {
            BoppinTheme {
                ShareCard(
                    SendingOn.State.Waiting(MusicApp("deezer", "Deezer"), takingAWhile = false),
                    tryAgain = {},
                    close = { closed++ }
                )
            }
        }
        compose.onNodeWithTag("record")
            .assert(hasContentDescription("Opening in Deezer"))
            .assert(SemanticsMatcher.expectValue(SemanticsProperties.LiveRegion, LiveRegionMode.Polite))
        compose.onAllNodes(anyText).assertCountEquals(0)
        compose.onNodeWithContentDescription("Close").performClick()
        assertEquals(1, closed)
    }

    @Test
    fun twoSecondsInTheRecordTellsAScreenReaderAMusicAppIsTakingAWhileAndStillNoWordsShow() {
        show(ShareEntry.State.Waiting(takingAWhile = false))
        state = ShareEntry.State.Waiting(takingAWhile = true)
        compose.waitForIdle()
        compose.onNodeWithTag("record")
            .assert(hasContentDescription("A music app is taking a while."))
            .assert(SemanticsMatcher.expectValue(SemanticsProperties.LiveRegion, LiveRegionMode.Polite))
        compose.onAllNodes(anyText).assertCountEquals(0)
    }

    @Test
    fun aRefusedShareSaysItsReasonWithoutThePasteBoxHintAndCloseAlone() {
        show(ShareEntry.State.Refused(Answers.refusal("paste/answers/saved/v1/bops/not-a-source-music-app.json")))
        compose.onNodeWithTag("refusal")
            .assert(hasText("Tidal links can't be converted yet."))
            .assert(SemanticsMatcher.expectValue(SemanticsProperties.LiveRegion, LiveRegionMode.Polite))
        compose.onAllNodesWithText("Paste", substring = true).assertCountEquals(0)
        compose.onAllNodesWithText("Try again").assertCountEquals(0)
        compose.onNodeWithText("Close").performClick()
        assertEquals(1, closed)
    }

    @Test
    fun noRefusalOnTheCardSaysWhatToPaste() {
        val refusals =
            Answers.files("paste/answers/saved/v1/bops").map(Answers::paste).filterIsInstance<PasteOutcome.Refused>()
        assertTrue(refusals.count { it.refusal.pasteInstead != null } > 3)
        show(ShareEntry.State.Refused(refusals.first().refusal))
        for (refused in refusals) {
            state = ShareEntry.State.Refused(refused.refusal)
            compose.waitForIdle()
            compose.onNodeWithTag("refusal").assert(
                hasText(Texts.says(refused.refusal, compose.activity.resources, withHint = false))
            )
            compose.onAllNodesWithText("Paste", substring = true).assertCountEquals(0)
        }
    }

    @Test
    fun aRefusalTryingAgainCanHelpWithOffersTryAgain() {
        show(ShareEntry.State.Refused(Answers.refusal("paste/answers/saved/v1/bops/look-failed.json")))
        compose.onNodeWithText("Try again").performClick()
        assertEquals(1, triedAgain)
        compose.onNodeWithText("Close").performClick()
        assertEquals(1, closed)
    }

    @Test
    fun theGiveUpSaysAMusicAppIsNotAnsweringWithTryAgain() {
        show(ShareEntry.State.Refused(Refusal.musicAppNotAnswering))
        compose.onNodeWithTag("refusal").assert(
            hasText("A music service isn't answering right now. Try again in a minute.")
        )
        compose.onNodeWithText("Try again").performClick()
        assertEquals(1, triedAgain)
    }

    @Test
    fun noAnswerShowsTryAgainAndCloseAlone() {
        show(ShareEntry.State.Refused(Refusal.noConnection))
        compose.onNodeWithTag("refusal").assertDoesNotExist()
        compose.onNodeWithText("Try again")
            .assert(SemanticsMatcher.expectValue(SemanticsProperties.LiveRegion, LiveRegionMode.Polite))
            .performClick()
        assertEquals(1, triedAgain)
        compose.onNodeWithText("Close").performClick()
        assertEquals(1, closed)
    }

    @Test
    fun aHandOverEndsTheWaitsWords() {
        show(ShareEntry.State.Waiting(takingAWhile = true))
        state = ShareEntry.State.HandOver(CompletableDeferred())
        compose.waitForIdle()
        compose.onNodeWithTag("record").assertDoesNotExist()
        compose.onNodeWithContentDescription("Close").assertDoesNotExist()
        compose.onAllNodes(anyText).assertCountEquals(0)
    }

    @Test
    fun aHandOverTakesTheCardAwayAtOnce() {
        show(ShareEntry.State.Waiting(takingAWhile = false))
        compose.onNodeWithTag("record").assertExists()
        compose.mainClock.autoAdvance = false
        state = ShareEntry.State.HandOver(CompletableDeferred())
        compose.mainClock.advanceTimeByFrame()
        // The test's dispatcher brings the new state only now, for the next frame.
        compose.waitForIdle()
        compose.mainClock.advanceTimeByFrame()
        compose.onNodeWithTag("record").assertDoesNotExist()
    }
}
