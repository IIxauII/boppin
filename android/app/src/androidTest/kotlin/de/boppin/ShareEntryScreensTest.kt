package de.boppin

import android.content.Intent
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.AndroidComposeTestRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry
import androidx.test.runner.lifecycle.Stage
import androidx.test.uiautomator.UiDevice
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestRule
import org.junit.runner.RunWith

/**
 * The Share card's screens, reached without a share sheet: each test starts the Share entry with the text a music app
 * would send, a link naming the stand-in's saved answer (`../tools/stand-in/`), and takes its screens as `ScreensTest`
 * does, whose head says what a test must do. Here, not there: its rule starts the boppin app's first screen, and
 * the Share entry starts with the text each test shares.
 */
@OptIn(ExperimentalTestApi::class)
@RunWith(AndroidJUnit4::class)
class ShareEntryScreensTest {
    private var scenario: ActivityScenario<ShareEntryActivity>? = null

    @get:Rule
    val compose =
        AndroidComposeTestRule<TestRule, ShareEntryActivity>(
            activityRule = TestRule { base, _ -> base },
            activityProvider = {
                var activity: ShareEntryActivity? = null
                checkNotNull(scenario) { "nothing shared yet" }.onActivity { activity = it }
                checkNotNull(activity)
            }
        )

    @Before
    fun reachTheStandIn() = letTheAppReachTheStandIn()

    /** As `ScreensTest`'s: without the largest text set on the emulator, the pass would check the default size and pass. */
    @Before
    fun theEmulatorIsAtTheLargestText() {
        if (!largestText) return
        val fontScale = InstrumentationRegistry.getInstrumentation().targetContext.resources.configuration.fontScale
        check(fontScale >= 2f) { "the pass at the largest text size runs at font scale $fontScale, not 2" }
    }

    @After
    fun endTheShare() {
        scenario?.close()
    }

    /**
     * The record turning and Close, and no words: the record tells a screen reader the wait. The stand-in holds the
     * answer 20 s, so the picture is taken well before the give-up ([Wait.GIVE_UP]). Close then ends the Share entry,
     * and the music app is back, here the screen the test started from: nothing of boppin's stays open.
     */
    @Test
    @LargestText
    fun theShareEntryWaiting() {
        share("bop/v1/bops/answers-after-20-s")
        compose.waitUntilAtLeastOneExists(waiting, ANSWER_TIMEOUT_MILLIS)
        compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Text)).assertCountEquals(0)
        compose.capture("share-entry-wait")
        if (picturesOnly) return

        compose.onNodeWithContentDescription("Close").performClick()
        assertTheShareEntryEnded()
    }

    @Test
    fun backEndsTheShareEntry() {
        if (picturesOnly) return
        share("bop/v1/bops/answers-after-20-s")
        compose.waitUntilAtLeastOneExists(waiting, ANSWER_TIMEOUT_MILLIS)
        UiDevice.getInstance(InstrumentationRegistry.getInstrumentation()).pressBack()
        assertTheShareEntryEnded()
    }

    /** A Tidal link: its reason without the Paste box's "Paste a … song link", and Close alone, which ends the Share entry. */
    @Test
    @LargestText
    fun aRefusedShare() {
        share("paste/v1/bops/not-a-source-music-app")
        compose.waitUntilAtLeastOneExists(hasText("Tidal links can't be converted yet."), ANSWER_TIMEOUT_MILLIS)
        compose.onAllNodesWithText("Paste", substring = true).assertCountEquals(0)
        compose.onAllNodesWithText("Try again").assertCountEquals(0)
        compose.capture("share-entry-refusal")
        if (picturesOnly) return

        compose.onNodeWithText("Close").performClick()
        assertTheShareEntryEnded()
    }

    /** A refusal trying again can help with: Try again beside Close. */
    @Test
    @LargestText
    fun aRefusedShareWithTryAgain() {
        share("paste/v1/bops/look-failed")
        compose.waitUntilAtLeastOneExists(hasText("Try again"), ANSWER_TIMEOUT_MILLIS)
        compose.capture("share-entry-refusal-try-again")
    }

    /**
     * The record telling the wait, either line: the wait starts as the activity does, and the emulator has shown the
     * window only 2 s later, when the record had moved on to the second.
     */
    private val waiting =
        hasTestTag("record") and
            (hasContentDescription("bopping") or hasContentDescription("A music app is taking a while."))

    /** Starts the Share entry as a music app's share sheet does, with what the music app shares. */
    private fun share(answer: String) {
        val app = InstrumentationRegistry.getInstrumentation().targetContext
        val send =
            Intent(Intent.ACTION_SEND)
                .setClass(app, ShareEntryActivity::class.java)
                .setType("text/plain")
                .putExtra(Intent.EXTRA_TEXT, "https://stand-in.test/$answer")
        scenario = ActivityScenario.launch(send)
    }

    /** The Share entry is gone, and no screen of boppin's took its place: not the first screen, not a Second share sheet. */
    private fun assertTheShareEntryEnded() {
        val ended = checkNotNull(scenario)
        val deadline = System.currentTimeMillis() + 5_000
        while (ended.state != Lifecycle.State.DESTROYED && System.currentTimeMillis() < deadline) Thread.sleep(100)
        assertEquals(Lifecycle.State.DESTROYED, ended.state)
        var resumed = emptyList<String>()
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            resumed =
                ActivityLifecycleMonitorRegistry.getInstance().getActivitiesInStage(Stage.RESUMED).map {
                    it.javaClass.name
                }
        }
        assertTrue("boppin opened $resumed", resumed.none { it.startsWith("de.boppin.") })
    }
}
