package de.boppin

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.AndroidComposeTestRule
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.services.storage.TestStorage
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

val theme: String
    get() = InstrumentationRegistry.getArguments().getString("theme") ?: "light"

val wideWindow: Boolean
    get() = InstrumentationRegistry.getArguments().getString("window") == "wide"

@Retention(AnnotationRetention.RUNTIME)
@Target(AnnotationTarget.FUNCTION)
annotation class WideWindow

val largestText: Boolean
    get() = InstrumentationRegistry.getArguments().getString("textSize") == "largest"

fun AndroidComposeTestRule<*, out ComponentActivity>.checkScreen(screen: String) {
    waitForIdle()
    if (!accessibilityChecks) return
    InstrumentationRegistry.getInstrumentation().waitForIdleSync()
    activity.waitForAFrameOnScreen()
    checkAccessibility("android-$screen-$theme")
}

/** The Screens workflow compares no picture named `looked-at-`, since the system draws part of what it shows. */
fun lookAt(screen: String) {
    val picture =
        checkNotNull(InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot()) {
            "no picture of $screen"
        }
    save(picture, "looked-at-android-$screen-$theme.png")
}

fun lookAtOnceStill(screen: String) {
    val automation = InstrumentationRegistry.getInstrumentation().uiAutomation
    val picture = stillPicture({ checkNotNull(automation.takeScreenshot()) { "no picture of $screen" } }) { it }
    save(picture, "looked-at-android-$screen-$theme.png")
}

private fun save(picture: Bitmap, name: String) {
    TestStorage().openOutputFile(name).use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
}

/**
 * Compose is idle once it has drawn, but the emulator's software GPU has taken seconds to put a frame on screen; a
 * frame drawn now is committed after every frame before it.
 */
private fun ComponentActivity.waitForAFrameOnScreen() {
    val committed = CountDownLatch(1)
    runOnUiThread {
        val view = window.decorView
        view.viewTreeObserver.registerFrameCommitCallback { committed.countDown() }
        view.invalidate()
    }
    check(committed.await(30, TimeUnit.SECONDS)) { "no frame reached the screen in 30 s" }
}

/** Two the same aren't enough: a stalled frame has stood on the emulator's screen for most of a second. */
private inline fun stillPicture(take: () -> Bitmap, changing: (last: Bitmap) -> Bitmap): Bitmap {
    var last = take()
    var same = 1
    repeat(30) {
        Thread.sleep(500)
        val next = take()
        if (next.sameAs(last)) {
            next.recycle()
            if (++same == 3) return last
        } else {
            last.recycle()
            last = next
            same = 1
        }
    }
    return changing(last)
}
