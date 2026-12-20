package de.boppin

import android.app.ActivityManager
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
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeFalse
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

private const val LINK = "https://boppin.de/s/Ab3dE9xZ"
private const val DEEZERS_REAL_LINK = "https://www.deezer.com/track/14408104"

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

    @Before
    fun approveTheClaims() {
        approveClaim(boppin, "boppin.de")
        approveClaim(standIns, "www.deezer.com")
    }

    @After
    fun leave() {
        device.pressHome()
        withdrawClaims(boppin)
        withdrawClaims(standIns)
    }

    @Test
    fun aClaimedLinkTappedInAChatAutoOpensTheSavedMusicAppsRealLink() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        tapTheLinkInAChat()
        assertNotNull(
            "Deezer didn't open its real link",
            device.wait(Until.findObject(By.text(MusicAppStandIn.OPENED + DEEZERS_REAL_LINK)), ANSWER_TIMEOUT_MILLIS)
        )
    }

    @Test
    fun backAfterAutoOpenShowsTheChatTheLinkWasTappedIn() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        tapTheLinkInAChat()
        assertNotNull(
            "Deezer didn't open",
            device.wait(Until.findObject(By.textStartsWith(MusicAppStandIn.OPENED)), ANSWER_TIMEOUT_MILLIS)
        )
        device.pressBack()
        assertNotNull("Back didn't lead to the chat", device.wait(Until.findObject(By.text(LINK)), 10_000))
        assertTrue("boppin shows after Back", device.wait(Until.gone(By.pkg(boppin)), 5_000) == true)
    }

    @Test
    fun aClaimedLinkLeftWithBackIsNotOpenedAgainFromRecents() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        tapInAChat(LINK)
        val song = By.text("Never Gonna Give You Up")
        assertNotNull("no Bop page", device.wait(Until.findObject(song), ANSWER_TIMEOUT_MILLIS))
        device.pressBack()
        assertTrue("the Bop page shows after Back", device.wait(Until.gone(song), 10_000) == true)
        device.pressBack()
        assertTrue("boppin shows after Back", device.wait(Until.gone(By.pkg(boppin)), 10_000) == true)

        val tasks = instrumentation.targetContext.getSystemService(ActivityManager::class.java).appTasks
        tasks.single { it.taskInfo?.baseIntent?.dataString == LINK }.moveToFront()
        val pasteBox = By.text(instrumentation.targetContext.getString(R.string.pasteBoxPlaceholder))
        assertNotNull("no Paste box", device.wait(Until.findObject(pasteBox), ANSWER_TIMEOUT_MILLIS))
        assertFalse("the link opened again", device.wait(Until.hasObject(song), 5_000) == true)
    }

    @Test
    fun onlyABopsShortLinkIsClaimed() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        assertTrue(LINK, opensInBoppin(LINK))
        for (query in listOf("utm=chat", "waited=1")) assertTrue(query, opensInBoppin("$LINK?$query"))
        for (address in listOf("$LINK/more", "https://boppin.de/privacy")) {
            assertEquals(
                address,
                false,
                opensInBoppin(address)
            )
        }
    }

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
        return instrumentation.targetContext.packageManager.queryIntentActivities(
            tap,
            PackageManager.MATCH_DEFAULT_ONLY
        ).any { it.activityInfo.packageName == boppin }
    }

    private fun tapTheLinkInAChat() {
        SavedMusicApp(instrumentation.targetContext).save(MusicApp("deezer", "Deezer"))
        tapInAChat(LINK)
    }
}
