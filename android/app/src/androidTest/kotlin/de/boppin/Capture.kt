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

val theme: String
    get() = InstrumentationRegistry.getArguments().getString("theme") ?: "light"

val picturesOnly: Boolean
    get() = InstrumentationRegistry.getArguments().getString("picturesOnly") == "YES"

val wideWindow: Boolean
    get() = InstrumentationRegistry.getArguments().getString("window") == "wide"

@Retention(AnnotationRetention.RUNTIME)
@Target(AnnotationTarget.FUNCTION)
annotation class WideWindow

val largestText: Boolean
    get() = InstrumentationRegistry.getArguments().getString("textSize") == "largest"

@Target(AnnotationTarget.FUNCTION)
@Retention(AnnotationRetention.RUNTIME)
annotation class LargestText

/**
 * Takes the window, not the display: the status bar's clock and icons change by themselves, its height has differed
 * between runs, and a system dialog has covered a screen.
 */
fun AndroidComposeTestRule<*, out ComponentActivity>.capture(screen: String) {
    waitForIdle()
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    instrumentation.waitForIdleSync()
    activity.waitForAFrameOnScreen()
    val windowWidth = activity.resources.configuration.screenWidthDp
    check(!wideWindow || windowWidth >= TWO_COLUMNS_FROM.value) {
        "the wide pass's window is $windowWidth dp wide, under $TWO_COLUMNS_FROM"
    }
    // Outside a Screens run the record turns and the cursor blinks, so no two pictures match.
    val picture = if (BuildConfig.SCREENS_RUN) steadyPicture(screen) else picture(screen)
    val name =
        listOfNotNull("android", screen, "wide".takeIf { wideWindow }, "largest-text".takeIf { largestText }, theme)
            .joinToString("-")
    save(picture, "$name.png")
    if (accessibilityChecks) checkAccessibility(name)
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
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
    val committed = CountDownLatch(1)
    runOnUiThread {
        val view = window.decorView
        view.viewTreeObserver.registerFrameCommitCallback { committed.countDown() }
        view.invalidate()
    }
    check(committed.await(30, TimeUnit.SECONDS)) { "no frame reached the screen in 30 s" }
}

private fun AndroidComposeTestRule<*, out ComponentActivity>.steadyPicture(screen: String): Bitmap =
    stillPicture({ picture(screen) }) { error("$screen kept changing for 15 s") }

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

private fun AndroidComposeTestRule<*, out ComponentActivity>.picture(screen: String): Bitmap =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        checkNotNull(InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot(activity.window)) {
            "no picture of $screen"
        }
    } else {
        activity.window.copied(screen)
    }

private fun Window.copied(screen: String): Bitmap {
    val picture = Bitmap.createBitmap(decorView.width, decorView.height, Bitmap.Config.ARGB_8888)
    val copied = CountDownLatch(1)
    var result = PixelCopy.ERROR_UNKNOWN
    PixelCopy.request(this, picture, {
        result = it
        copied.countDown()
    }, Handler(Looper.getMainLooper()))
    check(copied.await(10, TimeUnit.SECONDS)) { "no picture of $screen in 10 s" }
    check(result == PixelCopy.SUCCESS) { "no picture of $screen: PixelCopy ended in $result" }
    return picture
}
