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

class ShareSheet(private val tag: String) {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(instrumentation)
    private val openInBoppin = instrumentation.targetContext.getString(R.string.openInBoppinTitle)
    private val otherEntries =
        listOf(openInBoppin, instrumentation.targetContext.getString(R.string.openInMyMusicAppTitle))

    fun share(link: String) {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, link)
        instrumentation.context.startActivity(Intent.createChooser(send, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    private fun boppin(): UiObject2? {
        device.wait(Until.hasObject(By.res(SHEET_ROW)), ANSWER_TIMEOUT_MILLIS)
        repeat(4) {
            // The sheet puts an app it hasn't seen chosen last, and the rows below the screen's edge may not be there
            // until it opens to them.
            try {
                heldStill(::shareEntryOrFold)?.takeIf(::onScreen)?.let { return it }
                showMore()
            } catch (_: StaleObjectException) {
                Log.i(tag, "The share sheet rebuilt its rows while boppin was looked for")
            }
        }
        return null
    }

    /**
     * The other entries' rows are labelled boppin too, over their own names, and on Android 17 the top row can list one
     * above the folded boppin (Android Live Test run 50263436112).
     */
    private fun shareEntryOrFold(): UiObject2? = device.findObjects(By.res(SHEET_ROW).text(Boppin.NAME))
        .firstOrNull { row ->
            row.parent?.let { parent -> otherEntries.none { parent.hasObject(By.text(it)) } } == true
        }

    fun tapBoppin() {
        if (boppin() == null) failShowingTheSheet("boppin isn't in the share sheet")
        lookAt("share-sheet")
        // The sheet rebuilds its lists when any app on the phone changes, as Google's do after a boot, and loses a tap
        // that meets it (Android Live Test runs 50268959606 and 50275251461).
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
        // boppin is also gone for a moment from a sheet that stays, between two folds and while the sheet rebuilds its
        // lists (1.7 s in Android Live Test run 50267096727).
        val boppinsRow = By.res(SHEET_OR_FOLD_ROW).text(Boppin.NAME)
        return device.wait(Until.gone(boppinsRow), 10_000) == true &&
            device.wait(Until.hasObject(boppinsRow), 4_000) != true
    }

    /**
     * From Android 17 the sheet folds boppin's entries under one boppin, which asks which until one has been used
     * (#388), unless it lists them apart.
     */
    private fun pickTheShareEntry() {
        if (Build.VERSION.SDK_INT < ANDROID_17) return
        if (device.wait(Until.hasObject(inTheFold(openInBoppin)), 3_000) != true) return
        // The fold draws its rows late: Android Live Test run 49835618411 found the screen blank after its title.
        clickTheRowOf(
            device.wait(Until.findObject(inTheFold(Boppin.NAME)), 5_000)
                ?: failShowingTheSheet("the folded boppin offers no Share entry")
        )
    }

    private fun inTheFold(words: String): BySelector = By.res(FOLD_ROW).text(words)

    /**
     * The row's own click action goes first, as a tap's down and up can come so far apart on a busy emulator that the
     * sheet ignores it as a long press (944 ms in Android Live Test run 50019724447).
     */
    private fun clickTheRowOf(label: UiObject2) {
        val row = nodeOf(label)?.let { node ->
            generateSequence(node) { it.parent }.firstOrNull { AccessibilityAction.ACTION_CLICK in it.actionList }
        }
        if (row?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true) return
        Log.i(tag, "The row of \"${label.text}\" offers no click action, or didn't take it: tapping it")
        label.click()
    }

    private fun nodeOf(label: UiObject2): AccessibilityNodeInfo? {
        val text = label.text ?: return null
        val center = label.visibleCenter
        return windowRoots().flatMap { it.findAccessibilityNodeInfosByText(text) }
            .firstOrNull {
                it.text?.toString() == text && Rect().also(it::getBoundsInScreen).contains(center.x, center.y)
            }
    }

    /** UiAutomator finds a label in any window, so the focused one's root may not hold it. */
    private fun windowRoots(): List<AccessibilityNodeInfo> = instrumentation.uiAutomation.windows.mapNotNull {
        it.root
    }.ifEmpty { listOfNotNull(instrumentation.uiAutomation.rootInActiveWindow) }

    /** The sheet's own scroll action goes first, as a swipe would have to be timed against the sheet's animation. */
    fun showMore() {
        val scrolled = instrumentation.uiAutomation.rootInActiveWindow?.let(::scrollablesIn).orEmpty()
            .map { it.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD) }
        if (true !in scrolled) device.findObject(By.scrollable(true))?.scroll(Direction.DOWN, 1f)
        device.waitForIdle()
    }

    fun failShowingTheSheet(message: String): Nothing {
        lookAt("share-sheet-failed")
        val seen = ByteArrayOutputStream().also { device.dumpWindowHierarchy(it) }.toString()
        Log.e(tag, "$message. What UiAutomator found on screen:")
        seen.chunked(3_000).forEach { Log.e(tag, it) }
        throw AssertionError(message)
    }

    /** UiAutomator also finds the rows the sheet holds below the screen's edge, where no tap reaches. */
    private fun onScreen(label: UiObject2): Boolean {
        val bounds = label.visibleBounds
        return bounds.height() >= 20 && bounds.bottom <= device.displayHeight * 95 / 100
    }

    private fun scrollablesIn(node: AccessibilityNodeInfo): List<AccessibilityNodeInfo> =
        listOfNotNull(node.takeIf { it.isScrollable }) +
            (0 until node.childCount).mapNotNull(node::getChild).flatMap(::scrollablesIn)

    /** The sheet slides as it opens, and a tap goes where boppin was found. */
    private fun heldStill(find: () -> UiObject2?): UiObject2? {
        var last: Rect? = null
        repeat(20) {
            val found = find()
            val bounds = found?.visibleBounds
            if (bounds != null && bounds == last) return found
            last = bounds
            Thread.sleep(250)
        }
        return null
    }

    private companion object {
        // The launcher's icon and the fold's title say boppin too, so a row is found by the id of its name.
        const val SHEET_ROW = "android:id/text1"
        const val FOLD_ROW = "android:id/text"
        val SHEET_OR_FOLD_ROW: Pattern = Pattern.compile("$SHEET_ROW|$FOLD_ROW")

        const val TAPS = 4
    }
}

const val ANDROID_17 = 37
