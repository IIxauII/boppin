package de.boppin

import android.graphics.Bitmap
import android.os.Build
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

/**
 * Takes the boppin app's own window once Compose is idle and the screen shows what it drew, named
 * `android-<screen>-<theme>.png` as the screenshots branch names an app's pictures, for the workflow
 * to collect from the test storage service. The window, not the display: the status bar's clock and
 * icons change by themselves, its height has differed between runs, and a system dialog has covered
 * a screen. The emulator offers nothing as sure as the simulator's status bar override.
 */
fun AndroidComposeTestRule<*, out ComponentActivity>.capture(screen: String) {
    waitForIdle()
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    instrumentation.waitForIdleSync()
    activity.waitForAFrameOnScreen()
    val picture = steadyPicture(screen)
    TestStorage().openOutputFile("android-$screen-$theme.png").use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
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

/** The window's picture once two taken a moment apart are the same, the screen having caught up. */
private fun AndroidComposeTestRule<*, out ComponentActivity>.steadyPicture(screen: String): Bitmap {
    val automation = InstrumentationRegistry.getInstrumentation().uiAutomation
    var last = checkNotNull(automation.takeScreenshot(activity.window)) { "no picture of $screen" }
    repeat(20) {
        Thread.sleep(500)
        val next = checkNotNull(automation.takeScreenshot(activity.window)) { "no picture of $screen" }
        if (next.sameAs(last)) return next
        last = next
    }
    error("$screen kept changing for 10 s")
}
