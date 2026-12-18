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
            // Before Android 10 the share sheet shows no preview of what it shares.
            assertNotNull(
                "no Second share sheet",
                device.wait(Until.findObject(By.pkg("android")), ANSWER_TIMEOUT_MILLIS)
            )
        }
        lookAt("share-second-sheet")
        // boppin could be offered below the screen's edge.
        sheet.showMore()
        assertFalse(
            "boppin is offered in the Second share sheet",
            device.wait(Until.hasObject(By.text(Boppin.NAME)), 5_000)
        )
    }
}
