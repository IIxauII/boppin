package de.boppin

import android.content.Intent
import android.graphics.Rect
import android.os.Build
import android.util.Log
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.BySelector
import androidx.test.uiautomator.Direction
import androidx.test.uiautomator.StaleObjectException
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.Until
import java.io.ByteArrayOutputStream

/**
 * The system's share sheet, reached through UiAutomator as it is no screen of the boppin app's. [ShareFlowTest] and
 * [LiveTest] share a song link to boppin through it, as a music app does.
 */
class ShareSheet(private val tag: String) {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(instrumentation)

    /**
     * Shares [link] as a music app does. The test runs in the boppin app's process, so the sheet is asked by boppin,
     * and lists boppin as it does for a music app.
     */
    fun share(link: String) {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, link)
        instrumentation.context.startActivity(Intent.createChooser(send, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    /**
     * boppin in the share sheet, scrolled to: the sheet puts an app it hasn't seen chosen last, below its first rows,
     * twelfth of twelve on the Screens emulator.
     */
    private fun boppin(): UiObject2? {
        device.wait(Until.hasObject(By.scrollable(true)), ANSWER_TIMEOUT_MILLIS)
        repeat(4) {
            // The rows below the screen's edge may not be there at all until the sheet opens to them.
            device.wait(Until.hasObject(By.text(Boppin.NAME)), 5_000)
            heldStill(By.text(Boppin.NAME))?.takeIf(::onScreen)?.let { return it }
            showMore()
        }
        return null
    }

    /** Taps boppin in the sheet, which goes as the Share entry takes the link. */
    fun tapBoppin() {
        val boppin = boppin() ?: failShowingTheSheet("boppin isn't in the share sheet")
        lookAt("share-sheet")
        if (tapAndSeeTheSheetLeave(boppin)) return
        // A tap lost to the sheet rebuilding its rows under it opens nothing.
        Log.i(tag, "Neither the fold nor the sheet's leaving followed the tap on boppin: tapping it once more")
        if (!tapAndSeeTheSheetLeave(boppinAgain())) {
            failShowingTheSheet(
                "the share sheet stayed after the tap on boppin"
            )
        }
    }

    /**
     * Taps [boppin], and whether the sheet left after it. A sheet that stays after its fold's Share entry was picked
     * fails here: that tap was the sheet's to answer, and another on boppin would only open the fold again.
     */
    private fun tapAndSeeTheSheetLeave(boppin: UiObject2): Boolean {
        try {
            clickTheRowOf(boppin)
        } catch (_: StaleObjectException) {
            // The sheet rebuilds its rows as it fills in, with boppin where it stood (run 49039969946).
            clickTheRowOf(boppinAgain())
        }
        val folded = pickTheShareEntry()
        val left = device.wait(Until.gone(By.text(Boppin.NAME)), 10_000) == true
        if (folded && !left) failShowingTheSheet("the share sheet stayed after the tap on the fold's Share entry")
        return left
    }

    /**
     * From Android 17 the sheet folds the Share entry and Open in boppin under one boppin, which asks which until one
     * has been used (#388): the Share entry, labelled boppin, is picked there. An older sheet lists them apart, and
     * its own Open in boppin row must not be taken for the fold's. Whether the fold opened.
     */
    private fun pickTheShareEntry(): Boolean {
        if (Build.VERSION.SDK_INT < ANDROID_17) return false
        val openInBoppin = instrumentation.targetContext.getString(R.string.openInBoppinTitle)
        if (device.wait(Until.hasObject(By.text(openInBoppin)), 3_000) != true) return false
        // The fold's dialog is titled boppin too: its rows' words are android:id/text, the title's android:id/title.
        val shareEntry = By.res("android:id/text").text(Boppin.NAME)
        // The dialog draws its rows after its title: Android Live Test run 49835618411 found the screen blank between.
        clickTheRowOf(
            device.wait(Until.findObject(shareEntry), 5_000)
                ?: failShowingTheSheet("the folded boppin offers no Share entry")
        )
        return true
    }

    /**
     * Clicks the row that holds [label] with the row's own click action, as TalkBack does: a gesture's down and up can
     * come so far apart on a busy emulator that the sheet takes the tap for a long press, and ignores it (Android Live
     * Test run 50019724447: 944 ms). A row that takes no click action is tapped where [label] stands.
     */
    private fun clickTheRowOf(label: UiObject2) {
        val row = nodeOf(label)?.let { node ->
            generateSequence(node) { it.parent }.firstOrNull { AccessibilityAction.ACTION_CLICK in it.actionList }
        }
        if (row?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true) return
        Log.i(tag, "The row of \"${label.text}\" offers no click action, or didn't take it: tapping it")
        label.click()
    }

    /** The element UiAutomator found as [label]: the one with its words that stands where it does. */
    private fun nodeOf(label: UiObject2): AccessibilityNodeInfo? {
        val text = label.text ?: return null
        val center = label.visibleCenter
        return windowRoots().flatMap { it.findAccessibilityNodeInfosByText(text) }
            .firstOrNull {
                it.text?.toString() == text && Rect().also(it::getBoundsInScreen).contains(center.x, center.y)
            }
    }

    private fun boppinAgain(): UiObject2 = boppin() ?: failShowingTheSheet("boppin left the share sheet")

    /** Every window's elements, as UiAutomator finds the label in any of them, not only the focused one. */
    private fun windowRoots(): List<AccessibilityNodeInfo> = instrumentation.uiAutomation.windows.mapNotNull {
        it.root
    }.ifEmpty { listOfNotNull(instrumentation.uiAutomation.rootInActiveWindow) }

    /**
     * Opens the sheet to its full height, and on to the apps below, with its own scroll action, as TalkBack does: no
     * swipe to time against the sheet's animation.
     */
    fun showMore() {
        val scrolled = instrumentation.uiAutomation.rootInActiveWindow?.let(::scrollablesIn).orEmpty()
            .map { it.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD) }
        // A sheet that takes no scroll action is swiped, as a finger does.
        if (true !in scrolled) device.findObject(By.scrollable(true))?.scroll(Direction.DOWN, 1f)
        device.waitForIdle()
    }

    /**
     * Fails with the sheet as it stands, as the recording can't show what UiAutomator found: its picture goes to
     * looked-at/, and the windows' elements to logcat.
     */
    fun failShowingTheSheet(message: String): Nothing {
        lookAt("share-sheet-failed")
        val seen = ByteArrayOutputStream().also { device.dumpWindowHierarchy(it) }.toString()
        Log.e(tag, "$message. What UiAutomator found on screen:")
        seen.chunked(3_000).forEach { Log.e(tag, it) }
        throw AssertionError(message)
    }

    /** The sheet holds its lower rows below the screen's edge: UiAutomator finds them there, where no tap reaches. */
    private fun onScreen(label: UiObject2): Boolean {
        val bounds = label.visibleBounds
        return bounds.height() >= 20 && bounds.bottom <= device.displayHeight * 95 / 100
    }

    private fun scrollablesIn(node: AccessibilityNodeInfo): List<AccessibilityNodeInfo> =
        listOfNotNull(node.takeIf { it.isScrollable }) +
            (0 until node.childCount).mapNotNull(node::getChild).flatMap(::scrollablesIn)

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

const val ANDROID_17 = 37
