package de.boppin

import android.content.Intent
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

/** No Compose test rule: its clock would hold still the boppin app that the see-through screen opens. */
@RunWith(AndroidJUnit4::class)
class WhereASharedLinkOpensTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(instrumentation)
    private val standIns = instrumentation.context.packageName
    private val saved = SavedMusicApp(instrumentation.targetContext)

    @get:Rule
    val pastTheSlides = PastTheSlides()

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
        device.pressHome()
        withdrawClaims(standIns)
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

    private fun shareFromTheChat(text: String) {
        showInAChat(MESSAGE)
        instrumentation.context.startActivity(
            sending(text, OpenInMyMusicAppActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
    }

    private fun assertShows(otherwise: String, what: BySelector) =
        assertNotNull(otherwise, device.wait(Until.findObject(what), ANSWER_TIMEOUT_MILLIS))
}
