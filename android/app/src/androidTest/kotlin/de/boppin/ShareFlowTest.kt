package de.boppin

import android.content.Intent
import android.os.Build
import android.util.Log
import android.view.accessibility.AccessibilityNodeInfo
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.BySelector
import androidx.test.uiautomator.Direction
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.Until
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.io.ByteArrayOutputStream

/**
 * The Share entry from end to end, as a person uses it: the test shares a song link as a music app does, taps boppin
 * in the system's share sheet, and the Second share sheet opens by itself with the bop's short link under the song's
 * name, boppin left out of it. Both sheets are the system's, so the test reaches them through UiAutomator, and the
 * Second share sheet is looked at, never compared. Not retried: a flaky share is a finding.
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

        val boppin = boppinInTheSheet() ?: failShowingTheSheet("boppin isn't in the share sheet")
        lookAt("share-sheet")
        boppin.click()
        assertTrue("the share sheet stayed after the tap on boppin", device.wait(Until.gone(By.text(Boppin.NAME)), 10_000))

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val shortLink = device.wait(Until.findObject(By.textContains("boppin.de/s/Ab3dE9xZ")), ANSWER_TIMEOUT_MILLIS)
            assertNotNull("no Second share sheet with the short link", shortLink)
            if (device.wait(Until.hasObject(By.textContains("Never Gonna Give You Up")), 5_000) != true) {
                failShowingTheSheet("the Second share sheet doesn't name the song")
            }
        } else {
            // Android 10 brought the share sheet's preview of what it shares: Android 8's shows the sheet alone, and
            // the unit test ShareEntryTest checks the link it is handed.
            assertNotNull("no Second share sheet", device.wait(Until.findObject(By.pkg("android")), ANSWER_TIMEOUT_MILLIS))
        }
        lookAt("share-second-sheet")
        // Anywhere in the sheet, the rows below the screen's edge too.
        showMoreOfTheSheet()
        assertFalse("boppin is offered in the Second share sheet", device.wait(Until.hasObject(By.text(Boppin.NAME)), 5_000))
    }

    /**
     * boppin in the share sheet, scrolled to: the sheet puts an app it hasn't seen chosen last, below its first rows,
     * twelfth of twelve on the Screens emulator.
     */
    private fun boppinInTheSheet(): UiObject2? {
        device.wait(Until.hasObject(By.scrollable(true)), ANSWER_TIMEOUT_MILLIS)
        repeat(4) {
            // The rows below the screen's edge may not be there at all until the sheet opens to them.
            device.wait(Until.hasObject(By.text(Boppin.NAME)), 5_000)
            heldStill(By.text(Boppin.NAME))?.takeIf(::onScreen)?.let { return it }
            showMoreOfTheSheet()
        }
        return null
    }

    /** The sheet holds its lower rows below the screen's edge: UiAutomator finds them there, where no tap reaches. */
    private fun onScreen(label: UiObject2): Boolean {
        val bounds = label.visibleBounds
        return bounds.height() >= 20 && bounds.bottom <= device.displayHeight * 95 / 100
    }

    /**
     * Opens the sheet to its full height, and on to the apps below, with its own scroll action, as TalkBack does: no
     * swipe to time against the sheet's animation.
     */
    private fun showMoreOfTheSheet() {
        val scrolled = instrumentation.uiAutomation.rootInActiveWindow?.let(::scrollablesIn).orEmpty()
            .map { it.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD) }
        // A sheet that takes no scroll action is swiped, as a finger does.
        if (true !in scrolled) device.findObject(By.scrollable(true))?.scroll(Direction.DOWN, 1f)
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

    /** What `selector` finds once it stays put: the sheet slides as it opens, and a tap goes where boppin was found. */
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
