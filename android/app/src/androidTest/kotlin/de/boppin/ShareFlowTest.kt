package de.boppin

import android.content.Intent
import android.os.Build
import android.util.Log
import android.view.accessibility.AccessibilityNodeInfo
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.BySelector
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.Until
import org.junit.After
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.io.ByteArrayOutputStream

/**
 * The Share entry from end to end, as a person uses it: the test shares a song link as a music app does, taps boppin
 * in the system's share sheet, and the Second share sheet opens by itself with the bop's short link, boppin left out
 * of it. Both sheets are the system's, so the test reaches them through UiAutomator, and the Second share sheet is
 * looked at, never compared. Not retried: a flaky share is a finding.
 */
@RunWith(AndroidJUnit4::class)
class ShareFlowTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(instrumentation)

    @Before
    fun reachTheStandIn() = letTheAppReachTheStandIn()

    @After
    fun leaveTheSheets() {
        device.pressBack()
        device.pressHome()
    }

    /**
     * The link names the stand-in's saved answer (`../tools/stand-in/`), whose bop is Never Gonna Give You Up at
     * `../libs/bop/answers/saved/v1/bops/new-song.json`'s short link. The test runs in the boppin app's process, so the
     * system's share sheet is asked by boppin, and lists boppin as it does for a music app.
     */
    @Test
    fun sharingASongLinkOpensTheSecondShareSheetWithTheShortLink() {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "https://stand-in.test/bop/v1/bops/new-song")
        instrumentation.context.startActivity(Intent.createChooser(send, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

        (boppinInTheSheet() ?: failShowingTheSheet("boppin isn't in the share sheet")).click()
        assertTrue("the share sheet stayed after the tap on boppin", device.wait(Until.gone(By.text(Boppin.NAME)), 10_000))

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val shortLink = device.wait(Until.findObject(By.textContains("boppin.de/s/Ab3dE9xZ")), ANSWER_TIMEOUT_MILLIS)
            assertNotNull("no Second share sheet with the short link", shortLink)
        } else {
            // Android 10 brought the share sheet's preview of what it shares: Android 8's shows the sheet alone, and
            // the unit test ShareEntryTest checks the link it is handed.
            assertNotNull("no Second share sheet", device.wait(Until.findObject(By.pkg("android")), ANSWER_TIMEOUT_MILLIS))
        }
        lookAt("share-second-sheet")
        assertNull("boppin is offered in the Second share sheet", boppinInTheSheet())
    }

    /**
     * boppin in the share sheet, scrolled to: the sheet puts an app it hasn't seen chosen last, below its first rows,
     * twelfth of twelve on the Screens emulator.
     */
    private fun boppinInTheSheet(): UiObject2? {
        repeat(4) {
            if (device.wait(Until.hasObject(By.text(Boppin.NAME)), 5_000)) return heldStill(By.text(Boppin.NAME))
            showMoreOfTheSheet()
        }
        return null
    }

    /**
     * Opens the sheet to its full height, and on to the apps below, with its own scroll action, as TalkBack does: a
     * swipe of UiAutomator's, its scroll and a slow drag alike, moved nothing on the Screens emulator.
     */
    private fun showMoreOfTheSheet() {
        val root = instrumentation.uiAutomation.rootInActiveWindow ?: return
        scrollablesIn(root).forEach { it.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD) }
        device.waitForIdle()
    }

    private fun scrollablesIn(node: AccessibilityNodeInfo): List<AccessibilityNodeInfo> =
        listOfNotNull(node.takeIf { it.isScrollable }) + (0 until node.childCount).mapNotNull(node::getChild).flatMap(::scrollablesIn)

    /**
     * Fails with the sheet as it stands, as the recording can't show what UiAutomator found: its picture goes to
     * looked-at/, and the windows' elements to logcat.
     */
    private fun failShowingTheSheet(message: String): Nothing {
        lookAt("share-sheet-failed")
        val seen = ByteArrayOutputStream().also { device.dumpWindowHierarchy(it) }.toString()
        Log.e(TAG, "$message. What UiAutomator found on screen:")
        seen.chunked(3_000).forEach { Log.e(TAG, it) }
        throw AssertionError(message)
    }

    private companion object {
        const val TAG = "ShareFlowTest"
    }

    /**
     * What `selector` finds once it stays put: the sheet slides as it grows after a scroll, and a tap where boppin was a
     * moment before landed above the sheet and closed it.
     */
    private fun heldStill(selector: BySelector): UiObject2? {
        var last = device.findObject(selector)?.visibleBounds ?: return null
        repeat(20) {
            Thread.sleep(250)
            val found = device.findObject(selector) ?: return null
            if (found.visibleBounds == last) return found
            last = found.visibleBounds
        }
        return null
    }
}
