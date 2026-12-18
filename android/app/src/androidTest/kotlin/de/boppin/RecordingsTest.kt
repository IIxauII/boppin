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

val recording: Boolean
    get() = InstrumentationRegistry.getArguments().getString("recording") == "YES"

@Retention(AnnotationRetention.RUNTIME)
@Target(AnnotationTarget.CLASS)
annotation class Recording

/**
 * No Compose test rule: its clock moves the app's frames only while the test waits for Compose to idle, and a turning
 * record never idles.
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

    @Test
    @WideWindow
    fun theRiseAndTheLanding() {
        Thread.sleep(1_000)
        paste("bop/v1/bops/answers-after-3-s")
        waitFor(BOP_PAGE)
        Thread.sleep(3_000)
    }

    @Test
    fun aRefusal() {
        Thread.sleep(1_000)
        paste("paste/v1/bops/refused-after-3-s")
        waitFor(By.text("Try again"))
        Thread.sleep(3_000)
    }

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

    @Test
    fun backFromTheBopPage() {
        paste("bop/v1/bops/new-song")
        waitFor(BOP_PAGE)
        Thread.sleep(2_000)
        val y = device.displayHeight / 2
        // The system's edge gesture takes the shell's swipe as a person's.
        shell("input touchscreen swipe 2 $y ${device.displayWidth * 2 / 3} $y 1500")
        // The Paste box is no sign that it's done: the first screen stays under the Bop page.
        if (!device.wait(Until.gone(BOP_PAGE), 3_000)) device.pressBack()
        assertTrue("the Bop page stayed after Back", device.wait(Until.gone(BOP_PAGE), 5_000))
        Thread.sleep(3_000)
    }

    @Test
    @WideWindow
    fun aClaimedLinkWaitsAndLands() {
        Thread.sleep(1_000)
        openClaimedLink("HeldRead")
        waitFor(BOP_PAGE)
        Thread.sleep(3_000)
    }

    @Test
    @DeezerSaved
    fun aClaimedLinkRefused() {
        Thread.sleep(1_000)
        openClaimedLink("NoAnswer")
        waitFor(By.text("Try again"))
        Thread.sleep(3_000)
    }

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

    private fun openClaimedLink(id: String) {
        app.scenario.onActivity {
            it.startActivity(
                Intent(Intent.ACTION_VIEW, Uri.parse("https://boppin.de/s/$id")).setPackage(it.packageName)
            )
        }
    }

    private fun paste(answer: String) {
        waitFor(PASTE_BOX).click()
        // Pasted while the keyboard is still starting, the link is taken back by its start.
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
        val PASTE_BOX: BySelector = By.clazz("android.widget.EditText")

        val BOP_PAGE: BySelector = By.desc("Copy link")
    }
}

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
                    // stopped after a second (run 48978407061).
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
                        // Its output ends only once it has written the file whole.
                        val said =
                            ParcelFileDescriptor.AutoCloseInputStream(film).use { it.readBytes().decodeToString() }
                        Log.i("Filmed", "screenrecord for $name: $said")
                    }
                }
            }
        }
}
