package de.boppin

import android.content.Intent
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.test.ext.junit.rules.ActivityScenarioRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.BySelector
import androidx.test.uiautomator.Configurator
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import org.junit.Assert.assertTrue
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
 * No Compose test rule: it runs the boppin app's frames on its own clock, which moves only while the test waits for
 * Compose to idle, and a turning record never idles. The scenes go through the screen as a person would, with UiAutomator,
 * and the boppin app keeps time itself. The pauses are for whoever watches: a second of the screen before a step, and
 * the end held a while.
 */
@Recording
@RunWith(AndroidJUnit4::class)
class RecordingsTest {
    @get:Rule(order = 0)
    val filmed = Filmed()

    @get:Rule(order = 1)
    val pastTheSlides = PastTheSlides()

    @get:Rule(order = 2)
    val app = ActivityScenarioRule(MainActivity::class.java)

    @get:Rule(order = 3)
    val camera = filmed.camera

    private val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())

    @Before
    fun reachTheStandIn() = letTheAppReachTheStandIn()

    /** UiAutomator waits for the screen to settle before each step, which a turning record never does. */
    @Before
    fun noWaitForTheScreenToSettle() {
        Configurator.getInstance().waitForIdleTimeout = 0
    }

    /** The rise, the wait and the landing: the bop comes after 3 s. In two columns it lands in the left column's sleeve. */
    @Test
    @WideWindow
    fun theRiseAndTheLanding() {
        Thread.sleep(1_000)
        paste("bop/v1/bops/answers-after-3-s")
        waitFor(BOP_PAGE)
        Thread.sleep(3_000)
    }

    /** A refusal after 3 s: the record goes back to its rest, and the note shows above the box with Try again. */
    @Test
    fun aRefusal() {
        Thread.sleep(1_000)
        paste("paste/v1/bops/refused-after-3-s")
        waitFor(By.text("Try again"))
        Thread.sleep(3_000)
    }

    /** Back during a wait: the record goes back to its rest from the middle, and no note shows. */
    @Test
    fun backDuringAWait() {
        Thread.sleep(1_000)
        paste("bop/v1/bops/answers-after-20-s")
        waitFor(By.desc("bopping"))
        Thread.sleep(1_500)
        device.pressBack()
        assertTrue("the wait went on after Back", device.wait(Until.gone(By.desc("bopping")), 5_000))
        Thread.sleep(3_000)
    }

    /**
     * Back from the Bop page, by a slow swipe in from the left edge: the predictive back gesture previews the first
     * screen, at rest, before it lets go. Where the swipe is no back gesture, the system's Back takes its place.
     */
    @Test
    fun backFromTheBopPage() {
        paste("bop/v1/bops/new-song")
        waitFor(BOP_PAGE)
        Thread.sleep(2_000)
        val y = device.displayHeight / 2
        // The shell's swipe, which the system's edge gesture takes as a person's; the Paste box is no sign it's done,
        // since the first screen stays under the Bop page.
        shell("input touchscreen swipe 2 $y ${device.displayWidth * 2 / 3} $y 1500")
        if (!device.wait(Until.gone(BOP_PAGE), 3_000)) device.pressBack()
        assertTrue("the Bop page stayed after Back", device.wait(Until.gone(BOP_PAGE), 5_000))
        Thread.sleep(3_000)
    }

    /**
     * A Claimed link with no Saved music app: its screen comes over the first screen, the record rises over it and waits
     * as long as `../libs/bop/answers/by-hand/v1/bops/read/held.json` holds the read, and the Receiver's Bop page grows around it as it lands.
     */
    @Test
    @WideWindow
    fun aClaimedLinkWaitsAndLands() {
        Thread.sleep(1_000)
        openClaimedLink("HeldRead")
        waitFor(BOP_PAGE)
        Thread.sleep(3_000)
    }

    /**
     * A Claimed link with no answer at all, with a Saved music app: its screen goes by itself, the record flies back to
     * its rest, and once it is out of the way the first screen's note fades in, saying there is no connection, with Try
     * again.
     */
    @Test
    @DeezerSaved
    fun aClaimedLinkRefused() {
        Thread.sleep(1_000)
        openClaimedLink("NoAnswer")
        waitFor(By.text("Try again"))
        Thread.sleep(3_000)
    }

    /** Back during a Claimed link's wait: its screen goes, the record flies back to its rest, and no note shows. */
    @Test
    fun backDuringAClaimedLinksWait() {
        Thread.sleep(1_000)
        openClaimedLink("HeldRead")
        waitFor(By.desc("bopping"))
        Thread.sleep(1_500)
        device.pressBack()
        assertTrue("the wait went on after Back", device.wait(Until.gone(By.desc("bopping")), 5_000))
        Thread.sleep(3_000)
    }

    /** As Android hands the boppin app a Claimed link once boppin.de is approved for it (Steps.kt's `openClaimedLink`). */
    private fun openClaimedLink(id: String) {
        app.scenario.onActivity {
            it.startActivity(
                Intent(Intent.ACTION_VIEW, Uri.parse("https://boppin.de/s/$id")).setPackage(it.packageName)
            )
        }
    }

    /**
     * Taps the Paste box, so the keyboard comes up as for a person, then sets its text to a link that names the
     * stand-in's answer (`../tools/stand-in/`) in one edit, which the box reads as a paste.
     */
    private fun paste(answer: String) {
        waitFor(PASTE_BOX).click()
        // Pasted while the keyboard is still starting, the link is taken back by its start (Steps.kt's waitForTheKeyboard).
        val deadline = SystemClock.uptimeMillis() + 10_000
        while (!keyboardUp() && SystemClock.uptimeMillis() < deadline) Thread.sleep(100)
        Thread.sleep(300)
        // Found again: the keyboard has moved the box, and the first one found may be stale.
        waitFor(PASTE_BOX).text = "https://stand-in.test/$answer"
    }

    private fun keyboardUp(): Boolean {
        var up = false
        app.scenario.onActivity {
            up = ViewCompat.getRootWindowInsets(it.window.decorView)?.isVisible(WindowInsetsCompat.Type.ime()) == true
        }
        return up
    }

    private fun waitFor(selector: BySelector) =
        checkNotNull(device.wait(Until.findObject(selector), ANSWER_TIMEOUT_MILLIS)) {
            "$selector didn't show in ${ANSWER_TIMEOUT_MILLIS / 1000} s"
        }

    private companion object {
        /** The only text field on the first screen. */
        val PASTE_BOX: BySelector = By.clazz("android.widget.EditText")

        /** A Bop page, the Maker's or a Receiver's, by its Copy button. */
        val BOP_PAGE: BySelector = By.desc("Copy link")
    }
}

/**
 * Skips each test where the run makes no recordings, and on the tablet one not marked [WideWindow], before the boppin
 * app starts. Its [camera] films the rest with `screenrecord` into
 * `/sdcard/recordings/<test>[-wide]-animations-<on|off>.mp4`, for the workflow to pull: from the first screen, once
 * open, until the test ends, before the boppin app closes.
 */
class Filmed : TestRule {
    override fun apply(base: Statement, description: Description): Statement = object : Statement() {
        override fun evaluate() {
            assumeTrue("only the Android Recordings workflow films", recording)
            assumeTrue(
                "the tablet films only the scenes marked WideWindow",
                !wideWindow || description.getAnnotation(WideWindow::class.java) != null
            )
            closeADialogLeftFromTheBoot()
            base.evaluate()
        }
    }

    val camera =
        TestRule { base, description ->
            object : Statement() {
                override fun evaluate() {
                    val instrumentation = InstrumentationRegistry.getInstrumentation()
                    val off =
                        Settings.Global.getFloat(
                            instrumentation.targetContext.contentResolver,
                            Settings.Global.ANIMATOR_DURATION_SCALE,
                            1f
                        ) ==
                            0f
                    val name =
                        description.methodName + (if (wideWindow) "-wide" else "") +
                            if (off) "-animations-off" else "-animations-on"
                    shell("mkdir -p /sdcard/recordings")
                    // At the tablet's full 2560 x 1600 the emulator's encoder fell behind the motion and the clip
                    // stopped after a second (run 48978407061): wider screens are filmed at half their size.
                    val screen = instrumentation.targetContext.resources.displayMetrics
                    val size = if (screen.widthPixels >
                        1920
                    ) {
                        "--size ${screen.widthPixels / 2}x${screen.heightPixels / 2} "
                    } else {
                        ""
                    }
                    val film =
                        instrumentation.uiAutomation.executeShellCommand(
                            "screenrecord $size/sdcard/recordings/$name.mp4"
                        )
                    // screenrecord's first frames come a moment after it starts.
                    Thread.sleep(500)
                    try {
                        base.evaluate()
                    } finally {
                        shell("pkill -INT screenrecord")
                        // Its output ends once it has written the file whole, and says why where it stopped early.
                        val said =
                            ParcelFileDescriptor.AutoCloseInputStream(film).use { it.readBytes().decodeToString() }
                        Log.i("Filmed", "screenrecord for $name: $said")
                    }
                }
            }
        }
}
