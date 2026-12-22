package de.boppin

import android.app.Activity
import android.app.Instrumentation
import android.content.Intent
import android.content.pm.PackageManager
import androidx.core.net.toUri
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry
import androidx.test.runner.lifecycle.Stage
import androidx.test.uiautomator.By
import androidx.test.uiautomator.BySelector
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import java.util.concurrent.CopyOnWriteArrayList
import java.util.regex.Pattern
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assume.assumeFalse
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.ExternalResource
import org.junit.runner.RunWith

private const val DEEZERS_REAL_LINK = "https://www.deezer.com/track/14408104"
private const val MESSAGE = "Listen to this one"
private const val STAND_IN = "stand-in.test"
private const val NEW_SONG = "https://$STAND_IN/bop/v1/bops/new-song"
private const val SLOW_SONG = "https://$STAND_IN/bop/v1/bops/answers-after-20-s"

/** Each web link boppin opened, with the app it named. */
private class OpenCalls : Instrumentation.ActivityMonitor() {
    val made = CopyOnWriteArrayList<Pair<String?, String?>>()

    override fun onStartActivity(intent: Intent): Instrumentation.ActivityResult? {
        if (intent.action == Intent.ACTION_VIEW) made += intent.`package` to intent.dataString
        return null
    }
}

/** No Compose test rule: its clock would hold still the boppin app that the see-through screen opens. */
@RunWith(AndroidJUnit4::class)
class WhereASongLinkOpensTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(instrumentation)
    private val standIns = instrumentation.context.packageName
    private val boppin = instrumentation.targetContext.packageName
    private val openCalls = OpenCalls()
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

    /** A rule, as after a skip in `@Before` the `@After` would still run, with nothing to undo. */
    @get:Rule(order = 0)
    val notInADarkPass = object : ExternalResource() {
        override fun before() = assumeFalse("a dark pass takes pictures alone", picturesOnly)
    }

    @get:Rule(order = 1)
    val pastTheSlides = PastTheSlides()

    @Before
    fun reachTheStandIn() = letTheAppReachTheStandIn()

    @Before
    fun listenForOpenCalls() = instrumentation.addMonitor(openCalls)

    @Before
    fun theMusicAppIsThere() {
        saved.save(MusicApp("deezer", "Deezer"))
        approveClaim(standIns, "www.deezer.com")
        approveClaim(standIns, STAND_IN_LINK_HOST)
        addAddress(boppin, STAND_IN)
    }

    @After
    fun leave() {
        instrumentation.removeMonitor(openCalls)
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
        tapInAChat(NEW_SONG)
        assertShows("Deezer didn't open the bop's link", By.text(MusicAppStandIn.OPENED + DEEZERS_REAL_LINK))
        device.pressBack()
        assertShows("Back didn't lead to the chat", By.text(NEW_SONG))
    }

    @Test
    fun whereTheMusicAppIsNotInstalledACaughtSongOpensInTheBrowserAndNotInBoppinAgain() {
        onlyBoppinTakesDeezersLinks()
        tapInAChat(NEW_SONG)
        assertBoppinOpensInTheBrowser(DEEZERS_REAL_LINK)
    }

    @Test
    fun aCaughtLinkAlreadyInTheSavedMusicAppOpensInTheBrowser() {
        onlyBoppinTakesDeezersLinks()
        tapInAChat(DEEZERS_REAL_LINK)
        assertBoppinOpensInTheBrowser(DEEZERS_REAL_LINK)
    }

    @Test
    fun withNoSavedMusicAppACaughtLinkOpensInTheBrowser() {
        saved.clear()
        tapInAChat(NEW_SONG)
        assertBoppinOpensInTheBrowser(NEW_SONG)
    }

    @Test
    fun aCaughtLinkThatIsNoSongLinkOpensInTheBrowser() {
        val notASong = "https://$STAND_IN/paste/v1/bops/not-a-song"
        tapInAChat(notASong)
        assertBoppinOpensInTheBrowser(notASong)
    }

    @Test
    fun aCaughtLinkWithNoBopIn10SecondsShowsTheShareCardAndThenOpensInTheBrowser() {
        tapInAChat(SLOW_SONG)
        assertTheShareCardShows()
        assertBoppinOpensInTheBrowser(SLOW_SONG)
    }

    @Test
    fun aCaughtLinkWhoseLookIsDoneWithOnlyASearchLinkShowsTheBopPage() {
        saved.save(MusicApp("tidal", "Tidal"))
        tapInAChat("https://$STAND_IN/bop/v1/bops/known-song")
        assertShows("no Bop page", By.text("Never Gonna Give You Up"))
    }

    @Test
    fun aCaughtLinkWithOnlyASearchLinkAt10SecondsShowsTheBopPage() {
        saved.save(MusicApp("tidal", "Tidal"))
        tapInAChat(NEW_SONG)
        assertTheShareCardShows(opensIn = "Tidal")
        assertShows("no Bop page", By.text("Never Gonna Give You Up"))
    }

    @Test
    fun aCaughtLinksWaitLeftWithHomeOpensNothing() {
        tapInAChat(SLOW_SONG)
        assertTheShareCardShows()
        device.pressHome()
        Thread.sleep(Wait.GIVE_UP.inWholeMilliseconds + 2_000)
        assertEquals("boppin opened something after Home", emptyList<Pair<String?, String?>>(), openCalls.made)
        assertEquals("the Share card still waits behind Home", emptyList<Activity>(), seeThroughScreensLeft())
    }

    @Test
    fun aLinkForAnInstalledMusicAppOpensThereThoughItsAddressWasAdded() {
        onlyBoppinTakesDeezersLinks()
        approveClaim(standIns, "www.deezer.com")
        tapInAChat(DEEZERS_REAL_LINK)
        assertShows("Deezer didn't open its own link", By.text(MusicAppStandIn.OPENED + DEEZERS_REAL_LINK))
        assertEquals("boppin caught it", emptyList<Pair<String?, String?>>(), openCalls.made)
    }

    /** A stand-in is part of the tests, which boppin always sees; an app of someone else's only through `<queries>`. */
    @Test
    fun aLinkForAMusicAppOfSomeoneElsesOpensThere() {
        assumeTrue("this Android has no YouTube Music", shell("pm path $YOUTUBE_MUSIC").isNotBlank())
        approveClaim(YOUTUBE_MUSIC, "music.youtube.com")
        val link = "https://music.youtube.com/watch?v=dQw4w9WgXcQ"
        LinkOut.open(instrumentation.targetContext, link, ownTask = true)
        shell("am force-stop $YOUTUBE_MUSIC")
        assertEquals(listOf(YOUTUBE_MUSIC to link), openCalls.made)
    }

    private fun onlyBoppinTakesDeezersLinks() {
        withdrawClaims(standIns)
        addAddress(boppin, "www.deezer.com")
    }

    /** The one open call names the browser, so the link neither came back to boppin nor went by it. */
    private fun assertBoppinOpensInTheBrowser(link: String) {
        assertShows("$link didn't open in the browser", By.pkg(browser))
        assertEquals(listOf(browser to link), openCalls.made)
    }

    private fun seeThroughScreensLeft(): List<Activity> {
        var left = emptyList<Activity>()
        instrumentation.runOnMainSync {
            left =
                (Stage.entries - Stage.DESTROYED)
                    .flatMap(ActivityLifecycleMonitorRegistry.getInstance()::getActivitiesInStage)
                    .filterIsInstance<OpenInMyMusicAppActivity>()
        }
        return left
    }

    private fun assertTheShareCardShows(opensIn: String = "Deezer") = assertShows(
        "no Share card over the chat",
        By.pkg(boppin).desc(Pattern.compile("Opening in $opensIn|A music app is taking a while\\."))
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
