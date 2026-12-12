package de.boppin

import android.os.ParcelFileDescriptor
import android.provider.Settings
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestRule
import org.junit.runner.Description
import org.junit.runner.RunWith
import org.junit.runners.model.Statement

/** The Android Recordings workflow's run, which passes the instrumentation argument `recording`. */
val recording: Boolean
    get() = InstrumentationRegistry.getArguments().getString("recording") == "YES"

/** A test class the Android Recordings workflow runs (`annotation` there): every other run skips it ([Filmed]). */
@Retention(AnnotationRetention.RUNTIME)
@Target(AnnotationTarget.CLASS)
annotation class Recording

/**
 * The record's way in motion, for a PR to show (#318): each test is a scene a person would watch, filmed whole by
 * [Filmed]. The Android Recordings workflow builds the boppin app without the Screens run's stillness and runs them twice,
 * with animations on and off, on a phone and on a tablet; the tablet films only the scenes marked [WideWindow]. Other runs
 * skip them: they take no picture and check nothing a Screens test doesn't.
 *
 * The pauses are for whoever watches: a second of the screen before a step, and the end held a while.
 */
@OptIn(ExperimentalTestApi::class)
@Recording
@RunWith(AndroidJUnit4::class)
class RecordingsTest {
    @get:Rule(order = 0)
    val filmed = Filmed()

    @get:Rule(order = 1)
    val pastTheSlides = PastTheSlides()

    @get:Rule(order = 2)
    val compose = createAndroidComposeRule<MainActivity>()

    @get:Rule(order = 3)
    val camera = filmed.camera

    @Before
    fun reachTheStandIn() = letTheAppReachTheStandIn()

    /** The rise, the wait and the landing: the bop comes after 3 s. In two columns it lands in the left column's sleeve. */
    @Test
    @WideWindow
    fun theRiseAndTheLanding() {
        Thread.sleep(1_000)
        compose.paste("bop/v1/bops/answers-after-3-s")
        compose.waitUntilAtLeastOneExists(hasContentDescription("Copy link"), ANSWER_TIMEOUT_MILLIS)
        Thread.sleep(3_000)
    }

    /** A refusal after 3 s: the record goes back to its rest, and the note shows above the box with Try again. */
    @Test
    fun aRefusal() {
        Thread.sleep(1_000)
        compose.paste("paste/v1/bops/refused-after-3-s")
        compose.waitUntilAtLeastOneExists(hasText("Try again"), ANSWER_TIMEOUT_MILLIS)
        Thread.sleep(3_000)
    }

    /** Back during a wait: the record goes back to its rest from the middle, and no note shows. */
    @Test
    fun backDuringAWait() {
        Thread.sleep(1_000)
        compose.paste("bop/v1/bops/answers-after-20-s")
        compose.waitUntilAtLeastOneExists(hasContentDescription("bopping"), ANSWER_TIMEOUT_MILLIS)
        Thread.sleep(1_500)
        shell("input keyevent KEYCODE_BACK")
        compose.waitUntilDoesNotExist(hasContentDescription("bopping"), 5_000)
        Thread.sleep(3_000)
    }

    /**
     * Back from the Bop page, by a slow swipe in from the left edge: the predictive back gesture previews the first
     * screen, at rest, before it lets go. Where the swipe is no back gesture, the system's Back takes its place.
     */
    @Test
    fun backFromTheBopPage() {
        compose.paste("bop/v1/bops/new-song")
        compose.waitUntilAtLeastOneExists(hasContentDescription("Copy link"), ANSWER_TIMEOUT_MILLIS)
        Thread.sleep(2_000)
        val screen = InstrumentationRegistry.getInstrumentation().targetContext.resources.displayMetrics
        val y = screen.heightPixels / 2
        shell("input touchscreen swipe 1 $y ${screen.widthPixels * 2 / 3} $y 1500")
        compose.waitForIdle()
        if (compose.onAllNodes(hasTestTag("paste-box")).fetchSemanticsNodes().isEmpty()) shell("input keyevent KEYCODE_BACK")
        compose.waitUntilAtLeastOneExists(hasTestTag("paste-box"), 5_000)
        Thread.sleep(2_000)
    }
}

/**
 * Skips each test where the run makes no recordings, and on the tablet one not marked [WideWindow], before the boppin
 * app starts. Its [camera] films the rest with `screenrecord` into
 * `/sdcard/recordings/<test>[-wide]-animations-<on|off>.mp4`, for the workflow to pull: from the first screen, once
 * open, until the test ends, before the boppin app closes.
 */
class Filmed : TestRule {
    override fun apply(base: Statement, description: Description): Statement =
        object : Statement() {
            override fun evaluate() {
                assumeTrue("only the Android Recordings workflow films", recording)
                assumeTrue("the tablet films only the scenes marked WideWindow", !wideWindow || description.getAnnotation(WideWindow::class.java) != null)
                base.evaluate()
            }
        }

    val camera =
        TestRule { base, description ->
            object : Statement() {
                override fun evaluate() {
                    val instrumentation = InstrumentationRegistry.getInstrumentation()
                    val off = Settings.Global.getFloat(instrumentation.targetContext.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
                    val name = description.methodName + (if (wideWindow) "-wide" else "") + if (off) "-animations-off" else "-animations-on"
                    shell("mkdir -p /sdcard/recordings")
                    val film = instrumentation.uiAutomation.executeShellCommand("screenrecord /sdcard/recordings/$name.mp4")
                    // screenrecord's first frames come a moment after it starts.
                    Thread.sleep(500)
                    try {
                        base.evaluate()
                    } finally {
                        shell("pkill -INT screenrecord")
                        // Its output ends once it has written the file whole.
                        ParcelFileDescriptor.AutoCloseInputStream(film).use { it.readBytes() }
                    }
                }
            }
        }
}
