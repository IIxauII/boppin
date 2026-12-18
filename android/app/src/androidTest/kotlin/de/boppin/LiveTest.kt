package de.boppin

import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import java.util.regex.Pattern
import org.junit.After
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The live test (#53): app → boppin.de → app, for real. The Android Live Test workflow builds the boppin app against
 * boppin.de and runs only this class, with the instrumentation argument `live`; every other run skips it, its app
 * talking to the stand-in. "Blade Runner Blues" by Vangelis, the song of the store listing, as the iOS live test
 * shares it, so boppin.de knows it and the test proves the way there and back, not the music apps' answers.
 */
@RunWith(AndroidJUnit4::class)
class LiveTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(instrumentation)
    private val boppin = instrumentation.targetContext.packageName
    private val sheet = ShareSheet("LiveTest")

    /** Deezer's page for the song: Deezer's public search answered 691099 for "Blade Runner Blues" by Vangelis. */
    private val song = "https://www.deezer.com/track/691099"

    @get:Rule
    val pastTheSlides = PastTheSlides()

    @Before
    fun onlyInTheLiveTestWorkflow() {
        assumeTrue(
            "the Android Live Test workflow alone runs the live test",
            InstrumentationRegistry.getArguments().getString("live") == "YES"
        )
        closeADialogLeftFromTheBoot()
    }

    /**
     * An app that hung as the emulator booted, the launcher in run 49045457400, raised its "isn't responding" dialog
     * before the workflow could hide them, and it stood over the share sheet. Closed, the system starts it again.
     */
    private fun closeADialogLeftFromTheBoot() {
        device.findObject(By.res("android", "aerr_close"))?.let {
            it.click()
            device.waitForIdle()
        }
    }

    @After
    fun leave() {
        device.pressHome()
        withdrawClaims(boppin)
    }

    /**
     * Share the song's link to the Share entry as a music app does, read the short link boppin.de made from the Second
     * share sheet's preview, tap it in a chat as a Claimed link, and see the song's Bop page in the boppin app: with no
     * Saved music app, nothing Auto-opens.
     */
    @Test
    fun bladeRunnerBluesSharedToTheShareEntryOpensItsBopPageInTheApp() {
        sheet.share(song)
        sheet.tapBoppin()
        val preview = device.wait(Until.findObject(By.text(SHORT_LINK_IN_TEXT)), LIVE_ANSWER_TIMEOUT_MILLIS)
        lookAt("live-second-sheet")
        if (preview == null) sheet.failShowingTheSheet("no Second share sheet with a short link from boppin.de")
        val shortLink = shortLink(preview.text)
        Log.i("LiveTest", "boppin.de made $shortLink")
        device.pressBack()
        assertNotNull("$shortLink is no link the boppin app claims", ClaimedLink.of(shortLink))

        approveClaim(boppin, "boppin.de")
        tapInAChat(shortLink)
        val shown =
            device.wait(Until.hasObject(By.pkg(boppin).text("Blade Runner Blues")), LIVE_ANSWER_TIMEOUT_MILLIS) == true
        // The Bop page fades in over the record's landing, which runs on real time even with animations off: a
        // picture taken at once showed it unseen.
        lookAtOnceStill("live-bop-page")
        assertTrue("$shortLink didn't open the song's Bop page in the boppin app", shown)
        assertNotNull("the Bop page doesn't name Vangelis", device.findObject(By.pkg(boppin).text("Vangelis")))
    }

    private companion object {
        /** boppin.de asks every music app about the song before it answers, and an emulator just booted is slow. */
        const val LIVE_ANSWER_TIMEOUT_MILLIS = 2 * ANSWER_TIMEOUT_MILLIS

        /**
         * A text holding a short link, `[https://]<host>/s/<share ID>`: the sheet's preview has shown the link whole,
         * but a system may leave the scheme out, as iOS's sheet shows only the host. Any host, so a run pointed
         * elsewhere fails on the claim with the link it was given.
         */
        val SHORT_LINK_IN_TEXT: Pattern = Pattern.compile("""(?s).*?(https://)?([^\s/]+)/s/([0-9A-Za-z]{8})\b.*""")

        /** With `https://` always: the chat's Linkify would make a link without it `http://`, which nothing claims. */
        fun shortLink(text: String): String {
            val found = SHORT_LINK_IN_TEXT.matcher(text).also { check(it.matches()) { "no short link in \"$text\"" } }
            return "https://${found.group(2)}/s/${found.group(3)}"
        }
    }
}
