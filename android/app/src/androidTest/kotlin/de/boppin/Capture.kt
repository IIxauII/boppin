package de.boppin

import android.graphics.Bitmap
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
 * Takes the boppin app's own window once Compose is idle, named `android-<screen>-<theme>.png` as the
 * screenshots branch names an app's pictures, for the workflow to collect from the test storage
 * service. The window, not the display: the status bar's clock and icons change by themselves, its
 * height has differed between runs, and a system dialog has covered a screen. The emulator offers
 * nothing as sure as the simulator's status bar override.
 */
fun AndroidComposeTestRule<*, out ComponentActivity>.capture(screen: String) {
    waitForIdle()
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    instrumentation.waitForIdleSync()
    val picture = checkNotNull(instrumentation.uiAutomation.takeScreenshot(activity.window)) { "no picture of $screen" }
    TestStorage().openOutputFile("android-$screen-$theme.png").use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
}
