package de.boppin

import android.content.Intent
import android.content.pm.PackageManager
import androidx.core.net.toUri
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.BySelector
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import java.util.regex.Pattern
import org.junit.After
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assume.assumeFalse
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

private const val DEEZERS_REAL_LINK = "https://www.deezer.com/track/14408104"
private const val MESSAGE = "Listen to this one"
private const val STAND_IN = "stand-in.test"
private const val NEW_SONG = "https://$STAND_IN/bop/v1/bops/new-song"
private const val SLOW_SONG = "https://$STAND_IN/bop/v1/bops/answers-after-20-s"

/** No Compose test rule: its clock would hold still the boppin app that the see-through screen opens. */
@RunWith(AndroidJUnit4::class)
class WhereASongLinkOpensTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(instrumentation)
    private val standIns = instrumentation.context.packageName
    private val boppin = instrumentation.targetContext.packageName
    private val saved = SavedMusicApp(instrumentation.targetContext)
    private val browser by lazy {
        val anyPage = Intent(Intent.ACTION_VIEW, "https://an-ordinary-page.invalid".toUri())
        val opens =
            instrumentation.targetContext.packageManager.resolveActivity(
                anyPage.addCategory(Intent.CATEGORY_BROWSABLE),
                PackageManager.MATCH_DEFAULT_ONLY
            )
        checkNotNull(opens) { "this Android has no browser" }.activityInfo.packageName
    }

    @get:Rule
    val pastTheSlides = PastTheSlides()

    @Before
    fun notInADarkPass() = assumeFalse("a dark pass takes pictures alone", picturesOnly)

    @Before
    fun reachTheStandIn() = letTheAppReachTheStandIn()

    @Before
    fun theMusicAppIsThere() {
        saved.save(MusicApp("deezer", "Deezer"))
        approveClaim(standIns, "www.deezer.com")
        approveClaim(standIns, STAND_IN_LINK_HOST)
        addAddress(boppin, STAND_IN)
    }

    @After
    fun leave() {
        device.pressHome()
        withdrawClaims(standIns)
        for (host in listOf(STAND_IN, "www.deezer.com")) removeAddress(boppin, host)
        shell("am force-stop $browser")
    }

    @Test
    fun theBopsRealLinkOpensInTheMusicAppAndBackLeadsToTheChat() {
        shareFromTheChat(NEW_SONG)
        assertShows("Deezer didn't open the bop's link", By.text(MusicAppStandIn.OPENED + DEEZERS_REAL_LINK))
        device.pressBack()
        assertShows("Back didn't lead to the chat", By.text(MESSAGE))
    }

    @Test
    fun aLinkAlreadyInTheSavedMusicAppOpensAsItIs() {
        val link = "https://$STAND_IN_LINK_HOST/track/1"
        shareFromTheChat("Listen: $link")
        assertShows("the link didn't open as it is", By.text(MusicAppStandIn.OPENED + link))
    }

    @Test
    fun withOnlyASearchLinkTheBopPageShows() {
        saved.save(MusicApp("tidal", "Tidal"))
        shareFromTheChat("https://$STAND_IN/bop/v1/bops/known-song")
        assertShows("no Bop page", By.text("Never Gonna Give You Up"))
    }

    @Test
    fun withNoSavedMusicAppOneIsPickedInTheBoppinApp() {
        saved.clear()
        shareFromTheChat(NEW_SONG)
        assertShows("no music app can be picked", By.text("Open links in"))
    }

    @Test
    fun aCaughtLinkOpensInTheMusicAppAndBackLeadsToTheChat() {
        tapAndSeeBoppinCatchIt(NEW_SONG)
        assertShows("Deezer didn't open the bop's link", By.text(MusicAppStandIn.OPENED + DEEZERS_REAL_LINK))
        device.pressBack()
        assertShows("Back didn't lead to the chat", By.text(NEW_SONG))
    }

    @Test
    fun whereTheMusicAppIsNotInstalledACaughtSongOpensInTheBrowserAndNotInBoppinAgain() {
        onlyBoppinTakesDeezersLinks()
        tapAndSeeBoppinCatchIt(NEW_SONG)
        assertShows("the browser didn't open the bop's link", By.pkg(browser))
    }

    @Test
    fun aCaughtLinkAlreadyInTheSavedMusicAppOpensInTheBrowser() {
        onlyBoppinTakesDeezersLinks()
        tapAndSeeBoppinCatchIt(DEEZERS_REAL_LINK)
        assertShows("the link didn't open in the browser", By.pkg(browser))
    }

    @Test
    fun withNoSavedMusicAppACaughtLinkOpensInTheBrowser() {
        saved.clear()
        tapAndSeeBoppinCatchIt(NEW_SONG)
        assertShows("the link didn't open in the browser", By.pkg(browser))
    }

    @Test
    fun aCaughtLinkThatIsNoSongLinkOpensInTheBrowser() {
        tapAndSeeBoppinCatchIt("https://$STAND_IN/paste/v1/bops/not-a-song")
        assertShows("the link didn't open in the browser", By.pkg(browser))
    }

    @Test
    fun aCaughtLinkWithNoBopIn10SecondsShowsTheShareCardAndThenOpensInTheBrowser() {
        tapAndSeeBoppinCatchIt(SLOW_SONG)
        assertTheShareCardShows()
        assertShows("the link didn't open in the browser", By.pkg(browser))
    }

    @Test
    fun aCaughtLinkWithOnlyASearchLinkShowsTheBopPage() {
        saved.save(MusicApp("tidal", "Tidal"))
        tapAndSeeBoppinCatchIt("https://$STAND_IN/bop/v1/bops/known-song")
        assertShows("no Bop page", By.text("Never Gonna Give You Up"))
    }

    @Test
    fun aCaughtLinksWaitLeftWithHomeOpensNothing() {
        tapAndSeeBoppinCatchIt(SLOW_SONG)
        assertTheShareCardShows()
        device.pressHome()
        assertNotEquals(
            "the link opened in the browser after Home",
            true,
            device.wait(Until.hasObject(By.pkg(browser)), Wait.GIVE_UP.inWholeMilliseconds + 2_000)
        )
    }

    @Test
    fun aLinkForAnInstalledMusicAppOpensThereThoughItsAddressWasAdded() {
        onlyBoppinTakesDeezersLinks()
        approveClaim(standIns, "www.deezer.com")
        val caught = instrumentation.addMonitor(OpenInMyMusicAppActivity::class.java.name, null, false)
        tapInAChat(DEEZERS_REAL_LINK)
        assertShows("Deezer didn't open its own link", By.text(MusicAppStandIn.OPENED + DEEZERS_REAL_LINK))
        instrumentation.removeMonitor(caught)
        assertNull("boppin caught it", caught.lastActivity)
    }

    /** Without it, a link that Android gave the browser itself would pass for one boppin stepped aside for. */
    private fun tapAndSeeBoppinCatchIt(link: String) {
        val caught = instrumentation.addMonitor(OpenInMyMusicAppActivity::class.java.name, null, false)
        tapInAChat(link)
        assertNotNull("boppin didn't catch $link", caught.waitForActivityWithTimeout(ANSWER_TIMEOUT_MILLIS))
        instrumentation.removeMonitor(caught)
    }

    private fun onlyBoppinTakesDeezersLinks() {
        withdrawClaims(standIns)
        addAddress(boppin, "www.deezer.com")
    }

    private fun assertTheShareCardShows() = assertShows(
        "no Share card over the chat",
        By.pkg(boppin).desc(Pattern.compile("Opening in Deezer|A music app is taking a while\\."))
    )

    private fun shareFromTheChat(text: String) {
        showInAChat(MESSAGE)
        instrumentation.context.startActivity(
            sending(text, OpenInMyMusicAppActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
    }

    private fun assertShows(otherwise: String, what: BySelector) =
        assertNotNull(otherwise, device.wait(Until.findObject(what), ANSWER_TIMEOUT_MILLIS))
}
