package de.boppin

import android.graphics.Bitmap
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.services.storage.TestStorage

/** `light` or `dark`, which the workflow passes as the instrumentation argument `theme`. */
val theme: String
    get() = InstrumentationRegistry.getArguments().getString("theme") ?: "light"

/** The pass that takes each screen and stops, which the workflow passes as `picturesOnly`: the dark one. */
val picturesOnly: Boolean
    get() = InstrumentationRegistry.getArguments().getString("picturesOnly") == "YES"

/**
 * Takes the whole display, status bar included, once Compose is idle, named
 * `android-<screen>-<theme>.png` as the screenshots branch names an app's pictures. The workflow
 * collects it from the test storage service.
 */
fun ComposeTestRule.capture(screen: String) {
    waitForIdle()
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    instrumentation.waitForIdleSync()
    val picture = checkNotNull(instrumentation.uiAutomation.takeScreenshot()) { "no screenshot of $screen" }
    TestStorage().openOutputFile("android-$screen-$theme.png").use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
}
