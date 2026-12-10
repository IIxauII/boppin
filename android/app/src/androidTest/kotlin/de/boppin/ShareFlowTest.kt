package de.boppin

import android.content.Intent
import android.os.Build
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The Share entry from end to end, as a person uses it: the test shares a song link as a music app does, taps boppin
 * in the system's share sheet, and the Second share sheet opens by itself with the bop's short link, boppin left out
 * of it. Both sheets are the system's, so the test reaches them through UiAutomator, and the Second share sheet is
 * looked at, never compared. Not retried: a flaky share is a finding.
 */
@RunWith(AndroidJUnit4::class)
class ShareFlowTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(instrumentation)

    /** As in `ScreensTest`: the first request from an emulator just booted can be slow. */
    private val answerTimeoutMillis = 30_000L

    // As in ScreensTest: without it Android 17 lets no connection reach the stand-in.
    @Before
    fun reachTheStandIn() {
        if (Build.VERSION.SDK_INT < 37) return
        instrumentation.uiAutomation.grantRuntimePermission(instrumentation.targetContext.packageName, "android.permission.ACCESS_LOCAL_NETWORK")
    }

    @After
    fun leaveTheSheets() {
        device.pressBack()
        device.pressHome()
    }

    /**
     * The link names the stand-in's saved answer (`../tools/stand-in/`), whose bop is Never Gonna Give You Up at
     * `../libs/bop/answers/saved/v1/bops/new-song.json`'s short link. Shared from the test's own package, as a music
     * app other than boppin shares.
     */
    @Test
    fun sharingASongLinkOpensTheSecondShareSheetWithTheShortLink() {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "https://stand-in.test/bop/v1/bops/new-song")
        instrumentation.context.startActivity(Intent.createChooser(send, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

        val boppin = checkNotNull(device.wait(Until.findObject(By.text(Boppin.NAME)), answerTimeoutMillis)) { "boppin isn't in the share sheet" }
        boppin.click()
        device.wait(Until.gone(By.text(Boppin.NAME)), 10_000)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val shortLink = device.wait(Until.findObject(By.textContains("boppin.de/s/Ab3dE9xZ")), answerTimeoutMillis)
            assertNotNull("no Second share sheet with the short link", shortLink)
        } else {
            // Android 10 brought the share sheet's preview of what it shares: Android 8's shows the sheet alone, and
            // the unit test ShareEntryTest checks the link it is handed.
            assertNotNull("no Second share sheet", device.wait(Until.findObject(By.pkg("android")), answerTimeoutMillis))
        }
        // The sheet lists its apps a moment after it opens: boppin must not come in that time.
        assertFalse("boppin is offered in the Second share sheet", device.wait(Until.hasObject(By.text(Boppin.NAME)), 5_000))
        lookAt("share-second-sheet")
    }
}
