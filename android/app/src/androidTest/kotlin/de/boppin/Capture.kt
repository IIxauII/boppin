package de.boppin

import android.graphics.Bitmap
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.PixelCopy
import android.view.Window
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.AndroidComposeTestRule
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.services.storage.TestStorage
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** `light` or `dark`, which the workflow passes as the instrumentation argument `theme`. */
val theme: String
    get() = InstrumentationRegistry.getArguments().getString("theme") ?: "light"

/** The pass that takes each screen and stops, which the workflow passes as `picturesOnly`: the dark one. */
val picturesOnly: Boolean
    get() = InstrumentationRegistry.getArguments().getString("picturesOnly") == "YES"

/** The workflow's `wide` pass, on a tablet, which passes the instrumentation argument `window`. */
val wideWindow: Boolean
    get() = InstrumentationRegistry.getArguments().getString("window") == "wide"

/** A test the `wide` pass runs, in a window over 880 dp wide (#210); that pass runs no other. */
@Retention(AnnotationRetention.RUNTIME)
@Target(AnnotationTarget.FUNCTION)
annotation class WideWindow

/** The pass at the largest text size, which the workflow passes as `textSize`. */
val largestText: Boolean
    get() = InstrumentationRegistry.getArguments().getString("textSize") == "largest"

/**
 * A test the pass at the largest text size runs, which runs no other (`annotation` in the workflow): the Paste box,
 * the Bop page and the Share entry, as #53 asks.
 */
@Target(AnnotationTarget.FUNCTION)
@Retention(AnnotationRetention.RUNTIME)
annotation class LargestText

/**
 * Takes the boppin app's own window once Compose is idle and the screen shows what it drew, named
 * `android-<screen>[-wide][-largest-text]-<theme>.png` as the screenshots branch names an app's pictures, for
 * the workflow to collect from the test storage service. The window, not the display: the status bar's clock and
 * icons change by themselves, its height has differed between runs, and a system dialog has covered
 * a screen. The emulator offers nothing as sure as the simulator's status bar override.
 * Then checks the screen's accessibility, when the run asks: a screen that fails is still taken, but its test ends
 * there, so a later `capture` in the same test is neither taken nor checked until the first screen passes.
 */
fun AndroidComposeTestRule<*, out ComponentActivity>.capture(screen: String) {
    waitForIdle()
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    instrumentation.waitForIdleSync()
    activity.waitForAFrameOnScreen()
    // In a window narrower than the two columns, the wide pictures would be the phone's again.
    val windowWidth = activity.resources.configuration.screenWidthDp
    check(!wideWindow || windowWidth >= TWO_COLUMNS_FROM.value) { "the wide pass's window is $windowWidth dp wide, under $TWO_COLUMNS_FROM" }
    // Outside a Screens run the record turns and the cursor blinks: no two pictures would match.
    val picture = if (BuildConfig.SCREENS_RUN) steadyPicture(screen) else picture(screen)
    val name = listOfNotNull("android", screen, "wide".takeIf { wideWindow }, "largest-text".takeIf { largestText }, theme)
        .joinToString("-")
    save(picture, "$name.png")
    if (accessibilityChecks) checkAccessibility(name)
}

/**
 * Takes the whole display, for a screen that isn't the boppin app's own, such as the system's share sheet: looked at,
 * never compared, since the system draws it and the status bar's clock changes by itself. Named
 * `looked-at-android-<screen>-<theme>.png`, so the Screens workflow keeps it out of the comparison.
 */
fun lookAt(screen: String) {
    val picture = checkNotNull(InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot()) { "no picture of $screen" }
    save(picture, "looked-at-android-$screen-$theme.png")
}

/**
 * [lookAt] once three pictures of the display taken half a second apart are the same, or after 15 s: the Bop page
 * fades in over the record's landing, which runs on real time even with animations off, and was taken still unseen.
 */
fun lookAtOnceStill(screen: String) {
    val automation = InstrumentationRegistry.getInstrumentation().uiAutomation
    var last = checkNotNull(automation.takeScreenshot()) { "no picture of $screen" }
    var same = 1
    var tries = 0
    while (same < 3 && tries++ < 30) {
        Thread.sleep(500)
        val next = checkNotNull(automation.takeScreenshot()) { "no picture of $screen" }
        if (next.sameAs(last)) {
            next.recycle()
            same++
        } else {
            last.recycle()
            last = next
            same = 1
        }
    }
    save(last, "looked-at-android-$screen-$theme.png")
}

private fun save(picture: Bitmap, name: String) {
    TestStorage().openOutputFile(name).use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
}

/**
 * Compose is idle once it has drawn, but the emulator's software GPU has taken seconds to put a frame
 * on screen, and the window's picture is what is on screen: the Bop page was taken as the Paste box
 * still bopping. A frame drawn now is committed after every frame before it.
 */
private fun ComponentActivity.waitForAFrameOnScreen() {
    // Android 10 brought the callback; before it, the steady picture alone waits.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
    val committed = CountDownLatch(1)
    runOnUiThread {
        val view = window.decorView
        view.viewTreeObserver.registerFrameCommitCallback { committed.countDown() }
        view.invalidate()
    }
    check(committed.await(30, TimeUnit.SECONDS)) { "no frame reached the screen in 30 s" }
}

/**
 * The window's picture once three taken half a second apart are the same, the screen having caught
 * up: a stalled frame has stood on the emulator's screen for most of a second.
 */
private fun AndroidComposeTestRule<*, out ComponentActivity>.steadyPicture(screen: String): Bitmap {
    var last = picture(screen)
    var same = 1
    repeat(30) {
        Thread.sleep(500)
        val next = picture(screen)
        if (next.sameAs(last)) {
            next.recycle()
            if (++same == 3) return last
        } else {
            last.recycle()
            last = next
            same = 1
        }
    }
    error("$screen kept changing for 15 s")
}

private fun AndroidComposeTestRule<*, out ComponentActivity>.picture(screen: String): Bitmap =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        checkNotNull(InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot(activity.window)) { "no picture of $screen" }
    } else {
        activity.window.copied(screen)
    }

/**
 * Android 14 brought UiAutomation's picture of one window; before it, as on the Android Devices workflow's
 * Android 8, the window's own surface is copied, the same pixels without the status bar.
 */
private fun Window.copied(screen: String): Bitmap {
    val picture = Bitmap.createBitmap(decorView.width, decorView.height, Bitmap.Config.ARGB_8888)
    val copied = CountDownLatch(1)
    var result = PixelCopy.ERROR_UNKNOWN
    PixelCopy.request(this, picture, { result = it; copied.countDown() }, Handler(Looper.getMainLooper()))
    check(copied.await(10, TimeUnit.SECONDS)) { "no picture of $screen in 10 s" }
    check(result == PixelCopy.SUCCESS) { "no picture of $screen: PixelCopy ended in $result" }
    return picture
}
