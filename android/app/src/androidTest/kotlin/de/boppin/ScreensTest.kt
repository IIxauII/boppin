package de.boppin

import android.content.ClipData
import android.content.ClipboardManager
import android.os.Build
import android.os.SystemClock
import android.util.Log
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import okhttp3.OkHttpClient
import okhttp3.Request
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The boppin app's screens, for the Android Screens workflow to compare with the references
 * `references.txt` names. A screen added to the boppin app gets a `capture` here.
 *
 * On a PR the workflow runs every test light, and once more dark for the pictures alone: a tap does
 * in dark what it does in light, so a test with steps after its last `capture` leaves them with
 * `if (picturesOnly) return`. Each test starts the boppin app as if newly installed (`app/build.gradle.kts`).
 * A third pass, light, on a tablet, runs only the tests marked [WideWindow].
 *
 * A fourth, light at the largest text size, runs only the tests marked `@LargestText`: those of the Paste box,
 * the Bop page and the Share entry. Its pictures are looked at, never compared. Every pass checks each screen's
 * accessibility as it is taken (`AccessibilityChecks.kt`).
 *
 * The Android Devices workflow runs them all light on Android 8 (API 26), the oldest the boppin app takes, and on a
 * small phone with the newest Android. A step Android 8 can't take is left out by its API level with the reason
 * beside it, as `waitForAFrameOnScreen` in `Capture.kt` does: never silently.
 */
@OptIn(ExperimentalTestApi::class)
@RunWith(AndroidJUnit4::class)
class ScreensTest {
    @get:Rule
    val compose = createAndroidComposeRule<MainActivity>()

    /** How long a pasted link waits for its answer: the first request from an emulator just booted can be slow. */
    private val answerTimeoutMillis = 30_000L

    // Cleared with the app's data before each test. Without it Android 17 lets no connection reach the stand-in, and
    // a paste ends in "No connection" (app/src/debug/AndroidManifest.xml). Older Android has no such permission.
    @Before
    fun reachTheStandIn() {
        if (Build.VERSION.SDK_INT < 37) return
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        instrumentation.uiAutomation.grantRuntimePermission(instrumentation.targetContext.packageName, "android.permission.ACCESS_LOCAL_NETWORK")
    }

    /**
     * The workflow sets the largest text size on the emulator before the tests: without it, the pass would take and
     * check the screens at the default size and pass.
     */
    @Before
    fun theEmulatorIsAtTheLargestText() {
        if (!largestText) return
        val fontScale = InstrumentationRegistry.getInstrumentation().targetContext.resources.configuration.fontScale
        check(fontScale >= 2f) { "the pass at the largest text size runs at font scale $fontScale, not 2" }
    }

    /** Proves the run's plumbing: a screen that reads the API reads the saved answers from the stand-in. */
    @Test
    fun theStandInServesTheSavedAnswers() {
        if (picturesOnly) return
        val request = Request.Builder().url("${BuildConfig.API_BASE}/api/v1/music-apps").build()
        OkHttpClient().newCall(request).execute().use { assertEquals(200, it.code) }
    }

    @Test
    @LargestText
    @WideWindow
    fun thePasteBoxEmpty() {
        compose.onNodeWithContentDescription(Boppin.NAME).assertIsDisplayed()
        compose.capture("paste-box")
    }

    @Test
    @LargestText
    fun aRefusalUnderThePasteBox() {
        paste("paste/v1/bops/not-a-source-music-app")
        compose.waitUntilAtLeastOneExists(hasText("Tidal links", substring = true), answerTimeoutMillis)
        compose.capture("paste-box-refusal")
    }

    @Test
    @LargestText
    @WideWindow
    fun theMakersBopPage() {
        paste("bop/v1/bops/new-song")
        compose.waitUntilAtLeastOneExists(hasText("Never Gonna Give You Up"), answerTimeoutMillis)
        compose.onNode(hasContentDescription("Copy link")).assertIsDisplayed()
        compose.onNode(hasContentDescription("Share")).assertIsDisplayed()
        compose.capture("bop-page-maker")
    }

    /**
     * A music app no boppin app has a mark for shows in its place with the neutral mark and its name, and More apps
     * opens in place to show the rest, the footer under them.
     */
    @Test
    @LargestText
    fun theBopPageWithMoreAppsOpen() {
        paste("bop/v1/bops/unknown-music-app")
        compose.waitUntilAtLeastOneExists(hasContentDescription("Open in Napster"), answerTimeoutMillis)
        compose.onNode(hasContentDescription("Deezer", substring = true)).assertDoesNotExist()
        compose.onNodeWithText("More apps").performScrollTo().performClick()
        compose.waitUntilAtLeastOneExists(hasContentDescription("Open in Deezer"), 5_000)
        compose.onNodeWithText("Privacy and terms").performScrollTo()
        // To the very end, so the picture is the same however far a scroll carries.
        compose.onNode(hasScrollAction()).performTouchInput { swipeUp() }
        compose.capture("bop-page-more-apps")
    }

    /**
     * Pastes into the Paste box a link that names the stand-in's saved answer for `POST /api/v1/bops`
     * (`../tools/stand-in/`), from the clipboard, as the text field's own Paste does: typed, the link
     * would arrive a character at a time and wait for Return.
     */
    private fun paste(answer: String) {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        instrumentation.runOnMainSync {
            val clipboard = compose.activity.getSystemService(ClipboardManager::class.java)
            clipboard.setPrimaryClip(ClipData.newPlainText("link", "https://stand-in.test/$answer"))
        }
        val box = compose.onNodeWithTag("paste-box")
        box.performClick()
        waitForTheKeyboard()
        box.performSemanticsAction(SemanticsActions.PasteText)
    }

    /**
     * A person pastes once the keyboard is up. Pasted while it was still starting on the box, the
     * link was taken back by its start: the box stood empty while the paste bopped. A pass where it
     * never comes up goes on after 10 s.
     */
    private fun waitForTheKeyboard() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val deadline = SystemClock.uptimeMillis() + 10_000
        while (SystemClock.uptimeMillis() < deadline) {
            var shown = false
            instrumentation.runOnMainSync {
                shown = ViewCompat.getRootWindowInsets(compose.activity.window.decorView)?.isVisible(WindowInsetsCompat.Type.ime()) == true
            }
            if (shown) {
                compose.waitForIdle()
                return
            }
            Thread.sleep(100)
        }
        Log.w("ScreensTest", "The keyboard didn't come up in 10 s: pasting anyway, and the box may lose the link")
    }
}
