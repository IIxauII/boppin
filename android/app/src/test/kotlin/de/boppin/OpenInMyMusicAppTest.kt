package de.boppin

import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Looper
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf

/** Only what asks the Worker nothing: the activity's own API is boppin.de's. */
@RunWith(RobolectricTestRunner::class)
class OpenInMyMusicAppTest {
    private val app = RuntimeEnvironment.getApplication()

    private fun shared(text: String?): OpenInMyMusicAppActivity =
        started(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text))

    private fun caught(link: String): OpenInMyMusicAppActivity = started(Intent(Intent.ACTION_VIEW, Uri.parse(link)))

    private fun started(by: Intent): OpenInMyMusicAppActivity =
        Robolectric.buildActivity(OpenInMyMusicAppActivity::class.java, by).setup().get().also {
            shadowOf(Looper.getMainLooper()).idle()
        }

    @Test
    fun theShareSheetNamesItByItsTitle() {
        val entry = boppinInTheShareSheet().single { it.activityInfo.name == OpenInMyMusicAppActivity::class.java.name }
        assertEquals("Open in my music app", entry.loadLabel(app.packageManager))
    }

    @Test
    fun withNoLinkItEndsAtOnceAndOpensNothing() {
        SavedMusicApp(app).save(MusicApp("deezer", "Deezer"))
        for (text in listOf(null, "", "never gonna give you up")) {
            val activity = shared(text)
            assertTrue("$text", activity.isFinishing)
            assertNull("$text", shadowOf(activity).nextStartedActivity)
        }
    }

    @Test
    fun aLinkAlreadyInTheSavedMusicAppOpensInATaskOfItsOwnAndTheScreenEnds() {
        installed("de.music", "www.deezer.com")
        SavedMusicApp(app).save(MusicApp("deezer", "Deezer"))
        val activity = shared("https://www.deezer.com/album/119606442")
        val opened = checkNotNull(shadowOf(activity).nextStartedActivity)
        assertEquals(Intent.ACTION_VIEW, opened.action)
        assertEquals(Uri.parse("https://www.deezer.com/album/119606442"), opened.data)
        assertTrue(opened.flags and Intent.FLAG_ACTIVITY_NEW_TASK != 0)
        assertTrue(activity.isFinishing)
    }

    @Test
    fun withNoSavedMusicAppTheBoppinAppOpensWhereOneIsPickedAndTheScreenEnds() {
        val activity = shared("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")
        val opened = checkNotNull(shadowOf(activity).nextStartedActivity)
        assertTrue(opened.filterEquals(MainActivity.pickingAMusicApp(app)))
        assertEquals("the shared song was handed on", setOf(MainActivity.EXTRA_INTERNAL_TOKEN), opened.extras?.keySet())
        assertTrue(activity.isFinishing)
    }

    @Test
    fun aLinkOnEveryLinkHostOfAMusicAppCanBeCaught() {
        for (link in linksOnEveryLinkHost()) {
            val tap = Intent(Intent.ACTION_VIEW, Uri.parse(link)).addCategory(Intent.CATEGORY_BROWSABLE)
            val taken = app.packageManager.queryIntentActivities(tap, PackageManager.MATCH_DEFAULT_ONLY)
            assertEquals(link, listOf(OpenInMyMusicAppActivity::class.java.name), taken.map { it.activityInfo.name })
        }
    }

    @Test
    fun aCaughtLinkWithNothingToSendItOnToOpensInTheBrowserAndTheScreenEnds() {
        installed("de.browser", host = null)
        val spotify = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
        val deezer = "https://www.deezer.com/track/908604612"
        for ((saved, link) in listOf(null to spotify, MusicApp("deezer", "Deezer") to deezer)) {
            saved?.let(SavedMusicApp(app)::save)
            assertOpensInTheBrowser(link)
        }
    }

    @Test
    fun switchedOffInSettingsACaughtLinkOpensInTheBrowserAndASharedOneStillInTheMusicApp() {
        installed("de.browser", host = null)
        SavedMusicApp(app).save(MusicApp("deezer", "Deezer"))
        CatchingSwitch(app).off = true
        assertOpensInTheBrowser("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")

        installed("de.music", "www.deezer.com")
        val opened = checkNotNull(shadowOf(shared("https://www.deezer.com/album/119606442")).nextStartedActivity)
        assertEquals(Uri.parse("https://www.deezer.com/album/119606442"), opened.data)
    }

    @Test
    fun aCaughtNonHttpsOrUncaughtUriEndsAtOnceWithoutOpeningAnything() {
        installed("de.browser", host = null)
        val rejected = listOf(
            "file:///etc/passwd?https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
            "javascript:alert('https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC')",
            "tel:+4912345?https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
            "http://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
            "https://evil.example/track/1"
        )
        for (uri in rejected) {
            val activity = caught(uri)
            assertTrue(uri, activity.isFinishing)
            assertNull(uri, shadowOf(activity).nextStartedActivity)
        }
    }

    @Test
    fun aPoisonedSharedExtraEndsAtOnceWithoutCrashing() {
        SavedMusicApp(app).save(MusicApp("deezer", "Deezer"))
        val activity = started(poisonedIntent(Intent.ACTION_SEND, Intent.EXTRA_TEXT))
        assertTrue(activity.isFinishing)
        assertNull(shadowOf(activity).nextStartedActivity)
    }

    private fun assertOpensInTheBrowser(link: String) {
        val activity = caught(link)
        val opened = checkNotNull(shadowOf(activity).nextStartedActivity)
        assertEquals(Uri.parse(link), opened.data)
        assertEquals("de.browser", opened.`package`)
        assertTrue(activity.isFinishing)
    }
}
