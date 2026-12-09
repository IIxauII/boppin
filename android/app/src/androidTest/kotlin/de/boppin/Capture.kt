package de.boppin

import android.graphics.Bitmap
import android.view.WindowInsets
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.AndroidComposeTestRule
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.services.storage.TestStorage

/** `light` or `dark`, which the workflow passes as the instrumentation argument `theme`. */
val theme: String
    get() = InstrumentationRegistry.getArguments().getString("theme") ?: "light"

/** The pass that takes each screen and stops, which the workflow passes as `picturesOnly`: the dark one. */
val picturesOnly: Boolean
    get() = InstrumentationRegistry.getArguments().getString("picturesOnly") == "YES"

/**
 * Takes the display once Compose is idle and the boppin app's window has focus, so no system
 * window, such as a "not responding" dialog, is in the picture. Named
 * `android-<screen>-<theme>.png` as the screenshots branch names an app's pictures, for the
 * workflow to collect from the test storage service.
 * The status bar is cut off: it is the system's, and its clock and icons change by themselves,
 * where the emulator offers nothing as sure as the simulator's status bar override.
 */
fun AndroidComposeTestRule<*, out ComponentActivity>.capture(screen: String) {
    waitUntil(timeoutMillis = 30_000) { runOnUiThread { activity.hasWindowFocus() } }
    waitForIdle()
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    instrumentation.waitForIdleSync()
    var statusBar = 0
    runOnUiThread {
        statusBar = activity.window.decorView.rootWindowInsets.getInsets(WindowInsets.Type.statusBars()).top
    }
    val display = checkNotNull(instrumentation.uiAutomation.takeScreenshot()) { "no screenshot of $screen" }
    val picture = Bitmap.createBitmap(display, 0, statusBar, display.width, display.height - statusBar)
    TestStorage().openOutputFile("android-$screen-$theme.png").use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
}
