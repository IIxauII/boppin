package de.boppin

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
 * in the system's share sheet, and the Second share sheet opens by itself with the bop's short link under the song's
 * name, boppin left out of it. Both sheets are the system's, so the test reaches them through UiAutomator, and the
 * Second share sheet is looked at, never compared.
 */
@RunWith(AndroidJUnit4::class)
class ShareFlowTest {
    private val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
    private val sheet = ShareSheet("ShareFlowTest")

    @Before
    fun reachTheStandIn() = letTheAppReachTheStandIn()

    @After
    fun leaveTheSheets() {
        device.pressBack()
        device.pressHome()
    }

    /**
     * The link names the stand-in's saved answer (`../tools/stand-in/`), whose bop is Never Gonna Give You Up at
     * `../libs/bop/answers/saved/v1/bops/new-song.json`'s short link.
     */
    @Test
    fun sharingASongLinkOpensTheSecondShareSheetWithTheShortLink() {
        sheet.share("https://stand-in.test/bop/v1/bops/new-song")
        sheet.tapBoppin()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val shortLink =
                device.wait(Until.findObject(By.textContains("boppin.de/s/Ab3dE9xZ")), ANSWER_TIMEOUT_MILLIS)
            assertNotNull("no Second share sheet with the short link", shortLink)
            if (device.wait(Until.hasObject(By.textContains("Never Gonna Give You Up")), 5_000) != true) {
                sheet.failShowingTheSheet("the Second share sheet doesn't name the song")
            }
        } else {
            // Android 10 brought the share sheet's preview of what it shares: Android 8's shows the sheet alone, and
            // the unit test ShareEntryTest checks the link it is handed.
            assertNotNull(
                "no Second share sheet",
                device.wait(Until.findObject(By.pkg("android")), ANSWER_TIMEOUT_MILLIS)
            )
        }
        lookAt("share-second-sheet")
        // Anywhere in the sheet, the rows below the screen's edge too.
        sheet.showMore()
        assertFalse(
            "boppin is offered in the Second share sheet",
            device.wait(Until.hasObject(By.text(Boppin.NAME)), 5_000)
        )
    }
}
