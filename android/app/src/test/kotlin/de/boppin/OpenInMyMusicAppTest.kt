package de.boppin

import android.content.Intent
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

    private fun shared(text: String?): OpenInMyMusicAppActivity {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
        return Robolectric.buildActivity(OpenInMyMusicAppActivity::class.java, send).setup().get().also {
            shadowOf(Looper.getMainLooper()).idle()
        }
    }

    @Test
    fun theShareSheetNamesItByItsTitle() {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").setPackage(app.packageName)
        val entry =
            app.packageManager.queryIntentActivities(send, 0)
                .single { it.activityInfo.name == OpenInMyMusicAppActivity::class.java.name }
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
        assertNull("the shared song was handed on", opened.extras)
        assertTrue(activity.isFinishing)
    }
}
