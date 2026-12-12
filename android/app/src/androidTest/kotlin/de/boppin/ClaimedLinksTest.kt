package de.boppin

import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeFalse
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** The known bop's short link: the stand-in answers its read with Deezer's real link stored. */
private const val LINK = "https://boppin.de/s/Ab3dE9xZ"
private const val DEEZERS_REAL_LINK = "https://www.deezer.com/track/14408104"

/**
 * A Claimed link from end to end, as a Receiver meets it: boppin.de is approved for the boppin app by command, as
 * Android's own check of `/.well-known/assetlinks.json` can't approve a debug build (#227); the link is tapped in a
 * chat, and the Saved music app's real link opens in Deezer. Both are the test APK's stand-ins
 * (`app/src/androidTest/AndroidManifest.xml`), each in a task of its own, so they are reached through UiAutomator.
 * Not retried: a flaky Auto-open is a finding.
 */
@RunWith(AndroidJUnit4::class)
class ClaimedLinksTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(instrumentation)
    private val boppin = instrumentation.targetContext.packageName
    private val standIns = instrumentation.context.packageName

    @get:Rule
    val pastTheSlides = PastTheSlides()

    @Before
    fun reachTheStandIn() = letTheAppReachTheStandIn()

    /**
     * Android 12 brought `pm set-app-links`; before it, as on the Android Devices workflow's Android 8, `pm
     * set-app-link ... always` opens a package's links without asking.
     */
    @Before
    fun approveTheClaims() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            shell("pm set-app-links --package $boppin 2 boppin.de")
            shell("pm set-app-links --package $standIns 2 www.deezer.com")
        } else {
            shell("pm set-app-link $boppin always")
            shell("pm set-app-link $standIns always")
        }
    }

    @After
    fun leave() {
        device.pressHome()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            shell("pm set-app-links --package $boppin 0 all")
            shell("pm set-app-links --package $standIns 0 all")
        } else {
            shell("pm set-app-link $boppin undefined")
            shell("pm set-app-link $standIns undefined")
        }
    }

    @Test
    fun aClaimedLinkTappedInAChatAutoOpensTheSavedMusicAppsRealLink() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        tapTheLinkInAChat()
        assertNotNull("Deezer didn't open its real link", device.wait(Until.findObject(By.text(MusicAppStandIn.OPENED + DEEZERS_REAL_LINK)), ANSWER_TIMEOUT_MILLIS))
    }

    /** boppin steps behind the chat as it Auto-opens, as iOS's way back to the chat leads there. */
    @Test
    fun backAfterAutoOpenShowsTheChatTheLinkWasTappedIn() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        tapTheLinkInAChat()
        assertNotNull("Deezer didn't open", device.wait(Until.findObject(By.textStartsWith(MusicAppStandIn.OPENED)), ANSWER_TIMEOUT_MILLIS))
        device.pressBack()
        assertNotNull("Back didn't lead to the chat", device.wait(Until.findObject(By.text(LINK)), 10_000))
        assertTrue("boppin shows after Back", device.wait(Until.gone(By.pkg(boppin)), 5_000) == true)
    }

    /** Android's own resolution of the claim: the live links and the links page stay the browser's. */
    @Test
    fun onlyABopsShortLinkIsClaimed() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        assertTrue(LINK, opensInBoppin(LINK))
        assertTrue("$LINK?utm=chat", opensInBoppin("$LINK?utm=chat"))
        for (address in listOf("$LINK/live", "$LINK/links", "https://boppin.de/privacy")) assertEquals(address, false, opensInBoppin(address))
    }

    /** Android 15 brought leaving a query out of a claim; before it the boppin app takes the address and shows the Bop page. */
    @Test
    fun fromAndroid15AnAddressWithItsBrowserMeaningIsLeftToTheBrowser() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        val leftOut = Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM
        for (name in listOf("music-app", "made", "show")) {
            assertEquals(name, !leftOut, opensInBoppin("$LINK?$name=deezer"))
            assertEquals(name, !leftOut, opensInBoppin("$LINK?utm=chat&$name=1"))
        }
        assertTrue("an item with no value", opensInBoppin("$LINK?made="))
    }

    private fun opensInBoppin(address: String): Boolean {
        val tap = Intent(Intent.ACTION_VIEW, Uri.parse(address)).addCategory(Intent.CATEGORY_BROWSABLE)
        return instrumentation.targetContext.packageManager.queryIntentActivities(tap, PackageManager.MATCH_DEFAULT_ONLY).any { it.activityInfo.packageName == boppin }
    }

    /** The Saved music app is Deezer, set before the boppin app starts, as Settings keeps it. */
    private fun tapTheLinkInAChat() {
        SavedMusicApp(instrumentation.targetContext).save(MusicApp("deezer", "Deezer"))
        val chat = Intent().setClassName(standIns, ChatStandIn::class.java.name).putExtra(ChatStandIn.LINK, LINK).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        instrumentation.context.startActivity(chat)
        val link = checkNotNull(device.wait(Until.findObject(By.text(LINK)), 10_000)) { "the chat didn't show the link" }
        link.click()
    }
}
