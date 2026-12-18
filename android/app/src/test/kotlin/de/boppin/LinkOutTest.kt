package de.boppin

import android.app.Activity
import android.content.Intent
import android.net.Uri
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

@RunWith(RobolectricTestRunner::class)
class LinkOutTest {
    // An activity, as the Bop page opens links from: from the application a link would need a task of its own.
    private val activity = Robolectric.buildActivity(Activity::class.java).create().get()

    @Test
    fun privacyAndTermsOpensBoppinDesPageInTheBrowserNotInsideTheApp() {
        LinkOut.open(activity, Boppin.PRIVACY)
        val opened = checkNotNull(shadowOf(activity).nextStartedActivity)
        assertEquals(Intent.ACTION_VIEW, opened.action)
        assertEquals(Uri.parse("https://boppin.de/privacy"), opened.data)
        assertTrue(opened.hasCategory(Intent.CATEGORY_BROWSABLE))
        // Neither a screen of the boppin app nor a browser tab it hosts: the system picks what opens it.
        assertNull(opened.component)
        assertNull(opened.`package`)
        assertNull(opened.extras)
    }

    @Test
    fun aMusicAppsLinkIsHandedToTheSystemAsItCame() {
        val spotify = Answers.bop("bop/answers/saved/v1/bops/new-song.json").musicApps.first()
        LinkOut.open(activity, spotify.url)
        assertEquals(
            Uri.parse("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"),
            checkNotNull(shadowOf(activity).nextStartedActivity).data
        )
    }

    /** Auto-open's link goes to a task of its own, so boppin can step behind the app the Claimed link was tapped in. */
    @Test
    fun anAutoOpenedLinkOpensInATaskOfItsOwn() {
        val deezer = "https://www.deezer.com/track/14408104"
        assertTrue(LinkOut.open(activity, deezer, ownTask = true))
        val opened = checkNotNull(shadowOf(activity).nextStartedActivity)
        assertEquals(Uri.parse(deezer), opened.data)
        assertTrue(opened.flags and Intent.FLAG_ACTIVITY_NEW_TASK != 0)
    }
}
