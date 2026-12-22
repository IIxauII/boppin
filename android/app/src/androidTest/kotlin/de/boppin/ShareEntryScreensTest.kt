package de.boppin

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.UiDevice
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@OptIn(ExperimentalTestApi::class)
@RunWith(AndroidJUnit4::class)
class ShareEntryScreensTest {
    private val shareEntry = SharedInto(ShareEntryActivity::class.java)

    @get:Rule
    val compose = shareEntry.compose

    @Before
    fun reachTheStandIn() = letTheAppReachTheStandIn()

    @After
    fun endTheShare() {
        shareEntry.close()
    }

    @Test
    @LargestText
    fun theShareEntryWaiting() {
        shareEntry.share("bop/v1/bops/answers-after-20-s")
        compose.waitUntilAtLeastOneExists(waiting, ANSWER_TIMEOUT_MILLIS)
        compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Text)).assertCountEquals(0)
        compose.capture("share-entry-wait")
        if (picturesOnly) return

        compose.onNodeWithContentDescription("Close").performClick()
        shareEntry.assertItEnded()
    }

    @Test
    fun backEndsTheShareEntry() {
        if (picturesOnly) return
        shareEntry.share("bop/v1/bops/answers-after-20-s")
        compose.waitUntilAtLeastOneExists(waiting, ANSWER_TIMEOUT_MILLIS)
        UiDevice.getInstance(InstrumentationRegistry.getInstrumentation()).pressBack()
        shareEntry.assertItEnded()
    }

    @Test
    @LargestText
    fun aRefusedShare() {
        shareEntry.share("paste/v1/bops/not-a-source-music-app")
        compose.waitUntilAtLeastOneExists(hasText("Tidal links can't be converted yet."), ANSWER_TIMEOUT_MILLIS)
        compose.onAllNodesWithText("Paste", substring = true).assertCountEquals(0)
        compose.onAllNodesWithText("Try again").assertCountEquals(0)
        compose.capture("share-entry-refusal")
        if (picturesOnly) return

        compose.onNodeWithText("Close").performClick()
        shareEntry.assertItEnded()
    }

    @Test
    @LargestText
    fun aRefusedShareWithTryAgain() {
        shareEntry.share("paste/v1/bops/look-failed")
        compose.waitUntilAtLeastOneExists(hasText("Try again"), ANSWER_TIMEOUT_MILLIS)
        compose.capture("share-entry-refusal-try-again")
    }

    /** The emulator can show the window 2 s after the wait began, when the record has moved on to its second line. */
    private val waiting =
        hasTestTag("record") and
            (hasContentDescription("bopping") or hasContentDescription("A music app is taking a while."))
}
