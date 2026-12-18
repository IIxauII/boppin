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
import java.util.regex.Pattern

/**
 * The system's share sheet, reached through UiAutomator as it is no screen of the boppin app's. [ShareFlowTest] and
 * [LiveTest] share a song link to boppin through it, as a music app does.
 */
class ShareSheet(private val tag: String) {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(instrumentation)
    private val openInBoppin = instrumentation.targetContext.getString(R.string.openInBoppinTitle)

    /**
     * Shares [link] as a music app does. The test runs in the boppin app's process, so the sheet is asked by boppin,
     * and lists boppin as it does for a music app.
     */
    fun share(link: String) {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, link)
        instrumentation.context.startActivity(Intent.createChooser(send, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    /**
     * boppin in the share sheet, scrolled to: the Share entry, or the one boppin both entries are folded under. The
     * sheet puts an app it hasn't seen chosen last, below its first rows, twelfth of twelve on the Screens emulator.
     */
    private fun boppin(): UiObject2? {
        device.wait(Until.hasObject(By.res(SHEET_ROW)), ANSWER_TIMEOUT_MILLIS)
        repeat(4) {
            // The rows below the screen's edge may not be there at all until the sheet opens to them.
            heldStill(::shareEntryOrFold)?.takeIf(::onScreen)?.let { return it }
            showMore()
        }
        return null
    }

    /**
     * Open in boppin's row is labelled boppin too, over its own name, where the sheet lists the two entries apart. The
     * top row does so on Android 17 as well, above the folded boppin, when the sheet ranks them that high (Android
     * Live Test run 50263436112).
     */
    private fun shareEntryOrFold(): UiObject2? = device.findObjects(By.res(SHEET_ROW).text(Boppin.NAME))
        .firstOrNull { it.parent?.hasObject(By.text(openInBoppin)) == false }

    /**
     * Taps boppin in the sheet, which goes as the Share entry takes the link. The sheet rebuilds its lists when any app
     * on the phone changes, as Google's do after a boot, and loses a tap that meets it: the Share entry picked in a
     * fold opened before closes that fold, and opens a new one or nothing (Android Live Test runs 50268959606 and
     * 50275251461).
     */
    fun tapBoppin() {
        if (boppin() == null) failShowingTheSheet("boppin isn't in the share sheet")
        lookAt("share-sheet")
        repeat(TAPS) {
            if (tapAndSeeTheSheetLeave()) return
            Log.i(tag, "The share sheet stayed after the tap on boppin")
        }
        failShowingTheSheet("the share sheet stayed after $TAPS taps on boppin")
    }

    private fun tapAndSeeTheSheetLeave(): Boolean {
        try {
            if (!device.hasObject(inTheFold(Boppin.NAME))) {
                clickTheRowOf(boppin() ?: failShowingTheSheet("boppin left the share sheet"))
            }
            pickTheShareEntry()
        } catch (_: StaleObjectException) {
            Log.i(tag, "The share sheet rebuilt its rows under the tap on boppin")
        }
        // boppin is also gone for a moment from a sheet that stays: between two folds, and while the sheet rebuilds its
        // lists (1.7 s in Android Live Test run 50267096727).
        val boppinsRow = By.res(SHEET_OR_FOLD_ROW).text(Boppin.NAME)
        return device.wait(Until.gone(boppinsRow), 10_000) == true &&
            device.wait(Until.hasObject(boppinsRow), 4_000) != true
    }

    /**
     * From Android 17 the sheet folds the Share entry and Open in boppin under one boppin, which asks which until one
     * has been used (#388): the Share entry, labelled boppin, is picked there. No fold opens from a Share entry the
     * sheet lists apart, nor on an older Android.
     */
    private fun pickTheShareEntry() {
        if (Build.VERSION.SDK_INT < ANDROID_17) return
        if (device.wait(Until.hasObject(inTheFold(openInBoppin)), 3_000) != true) return
        // The dialog draws its rows after its title: Android Live Test run 49835618411 found the screen blank between.
        val entry = device.wait(Until.findObject(inTheFold(Boppin.NAME)), 5_000)
            ?: failShowingTheSheet("the folded boppin offers no Share entry")
        val probe = InstrumentationRegistry.getArguments().getString("probe").orEmpty()
        if (probe.startsWith("rebuild-") && !probed) {
            probed = true
            Log.i(tag, "PROBE: changing a package under the open fold")
            val out = instrumentation.uiAutomation.executeShellCommand("pm disable-user --user 0 com.google.android.apps.bard")
            Log.i(tag, "PROBE: " + android.os.ParcelFileDescriptor.AutoCloseInputStream(out).bufferedReader().readText())
            Thread.sleep(probe.removePrefix("rebuild-").toLong())
        }
        clickTheRowOf(entry)
        Log.i(tag, "PROBE: clicked the fold's Share entry")
    }

    private var probed = false

    private fun inTheFold(words: String): BySelector = By.res(FOLD_ROW).text(words)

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

    /**
     * What [find] finds once it is there and stays put: the sheet slides as it opens, and a tap goes where boppin was
     * found.
     */
    private fun heldStill(find: () -> UiObject2?): UiObject2? {
        var last: Rect? = null
        repeat(20) {
            val found = try {
                find()?.let { it to it.visibleBounds }
            } catch (_: StaleObjectException) {
                null
            }
            if (found != null && found.second == last) return found.first
            last = found?.second
            Thread.sleep(250)
        }
        return null
    }

    /**
     * The ids of a row's name, as boppin alone is also the launcher's icon, seen before the sheet is drawn, and the
     * fold's title, android:id/title.
     */
    private companion object {
        const val SHEET_ROW = "android:id/text1"
        const val FOLD_ROW = "android:id/text"
        val SHEET_OR_FOLD_ROW: Pattern = Pattern.compile("$SHEET_ROW|$FOLD_ROW")

        const val TAPS = 4
    }
}

const val ANDROID_17 = 37
