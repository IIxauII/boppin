package de.boppin

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.UiDevice
import org.junit.After
import org.junit.Assume.assumeFalse
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@OptIn(ExperimentalTestApi::class)
@RunWith(AndroidJUnit4::class)
class OpenInMyMusicAppScreensTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(instrumentation)
    private val openInMyMusicApp = SharedInto(OpenInMyMusicAppActivity::class.java)

    @get:Rule
    val compose = openInMyMusicApp.compose

    @Before
    fun reachTheStandIn() = letTheAppReachTheStandIn()

    @Before
    fun aMusicAppIsSaved() = SavedMusicApp(instrumentation.targetContext).save(MusicApp("deezer", "Deezer"))

    @After
    fun endTheShare() = openInMyMusicApp.close()

    @Test
    @LargestText
    fun theWaitForTheSavedMusicApp() {
        waitForAnAnswerThatTakes20Seconds()
        compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Text)).assertCountEquals(0)
        compose.capture("open-in-my-music-app-wait")
        if (picturesOnly) return

        compose.onNodeWithContentDescription("Close").performClick()
        openInMyMusicApp.assertItEnded()
    }

    @Test
    fun backEndsIt() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        waitForAnAnswerThatTakes20Seconds()
        device.pressBack()
        openInMyMusicApp.assertItEnded()
    }

    @Test
    fun homeEndsIt() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        waitForAnAnswerThatTakes20Seconds()
        device.pressHome()
        openInMyMusicApp.assertItEnded()
    }

    @Test
    @LargestText
    fun aRefusal() {
        openInMyMusicApp.share("paste/v1/bops/not-a-source-music-app")
        compose.waitUntilAtLeastOneExists(hasText("Tidal links can't be converted yet."), ANSWER_TIMEOUT_MILLIS)
        compose.capture("open-in-my-music-app-refusal")
        if (picturesOnly) return

        compose.onNodeWithText("Close").performClick()
        openInMyMusicApp.assertItEnded()
    }

    @Test
    @LargestText
    fun aRefusalWithTryAgain() {
        openInMyMusicApp.share("paste/v1/bops/look-failed")
        compose.waitUntilAtLeastOneExists(hasText("Try again"), ANSWER_TIMEOUT_MILLIS)
        compose.capture("open-in-my-music-app-refusal-try-again")
    }

    private fun waitForAnAnswerThatTakes20Seconds() {
        openInMyMusicApp.share("bop/v1/bops/answers-after-20-s")
        compose.waitUntilAtLeastOneExists(
            hasTestTag("record") and waitSaying("Opening in Deezer"),
            ANSWER_TIMEOUT_MILLIS
        )
    }
}
