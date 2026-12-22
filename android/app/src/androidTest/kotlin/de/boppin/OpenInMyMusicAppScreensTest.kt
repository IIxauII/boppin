package de.boppin

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.BySelector
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import org.junit.After
import org.junit.Assert.assertNotNull
import org.junit.Assume.assumeFalse
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

private const val DEEZERS_REAL_LINK = "https://www.deezer.com/track/14408104"
private const val MESSAGE = "Listen to this one"

@OptIn(ExperimentalTestApi::class)
@RunWith(AndroidJUnit4::class)
class OpenInMyMusicAppScreensTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(instrumentation)
    private val standIns = instrumentation.context.packageName
    private val saved = SavedMusicApp(instrumentation.targetContext)
    private val openInMyMusicApp = SharedInto(OpenInMyMusicAppActivity::class.java)

    @get:Rule(order = 0)
    val pastTheSlides = PastTheSlides()

    @get:Rule(order = 1)
    val compose = openInMyMusicApp.compose

    @Before
    fun reachTheStandIn() = letTheAppReachTheStandIn()

    @Before
    fun theMusicAppIsThere() {
        saved.save(MusicApp("deezer", "Deezer"))
        approveClaim(standIns, "www.deezer.com")
        approveClaim(standIns, STAND_IN_LINK_HOST)
    }

    @After
    fun leave() {
        openInMyMusicApp.close()
        device.pressHome()
        withdrawClaims(standIns)
    }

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

    @Test
    fun theBopsRealLinkOpensInTheMusicAppAndBackLeadsToTheChat() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        shareFromTheChat("https://stand-in.test/bop/v1/bops/new-song")
        assertShows("Deezer didn't open the bop's link", By.text(MusicAppStandIn.OPENED + DEEZERS_REAL_LINK))
        device.pressBack()
        assertShows("Back didn't lead to the chat", By.text(MESSAGE))
    }

    @Test
    fun aLinkAlreadyInTheSavedMusicAppOpensAsItIs() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        val link = "https://$STAND_IN_LINK_HOST/track/1"
        shareFromTheChat("Listen: $link")
        assertShows("the link didn't open as it is", By.text(MusicAppStandIn.OPENED + link))
    }

    @Test
    fun withOnlyASearchLinkTheBopPageShows() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        saved.save(MusicApp("tidal", "Tidal"))
        shareFromTheChat("https://stand-in.test/bop/v1/bops/known-song")
        assertShows("no Bop page", By.text("Never Gonna Give You Up"))
    }

    @Test
    fun withNoSavedMusicAppOneIsPickedInTheBoppinApp() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        saved.clear()
        shareFromTheChat("https://stand-in.test/bop/v1/bops/new-song")
        assertShows("no music app can be picked", By.text("Open links in"))
    }

    private fun waitForAnAnswerThatTakes20Seconds() {
        openInMyMusicApp.share("bop/v1/bops/answers-after-20-s")
        // The emulator can show the window 2 s after the wait began, when the record has moved on to its second line.
        val said = hasContentDescription("Opening in Deezer") or hasContentDescription("A music app is taking a while.")
        compose.waitUntilAtLeastOneExists(hasTestTag("record") and said, ANSWER_TIMEOUT_MILLIS)
    }

    private fun shareFromTheChat(text: String) {
        showInAChat(MESSAGE)
        openInMyMusicApp.shareFrom(instrumentation.context, text)
    }

    private fun assertShows(otherwise: String, what: BySelector) =
        assertNotNull(otherwise, device.wait(Until.findObject(what), ANSWER_TIMEOUT_MILLIS))
}
