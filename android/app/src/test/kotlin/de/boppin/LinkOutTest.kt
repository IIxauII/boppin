package de.boppin

import android.app.Activity
import android.content.ComponentName
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf

private const val BOPPINS_OWN = "https://boppin.de/s/Ab3dE9xZ"

@RunWith(RobolectricTestRunner::class)
class LinkOutTest {
    private val app = RuntimeEnvironment.getApplication()

    // An activity, as a link opened from the application would need a task of its own.
    private val activity = Robolectric.buildActivity(Activity::class.java).create().get()

    @Test
    fun privacyAndTermsOpensBoppinDesPageInTheBrowserNotInsideTheApp() {
        // Robolectric reads boppin's claim as all of boppin.de, so it takes boppin for one that opens this page.
        installed("de.browser", host = null)
        LinkOut.open(activity, Boppin.PRIVACY)
        val opened = checkNotNull(shadowOf(activity).nextStartedActivity)
        assertEquals(Intent.ACTION_VIEW, opened.action)
        assertEquals(Uri.parse("https://boppin.de/privacy"), opened.data)
        assertTrue(opened.hasCategory(Intent.CATEGORY_BROWSABLE))
        assertNull(opened.component)
        assertEquals("de.browser", opened.`package`)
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

    @Test
    fun anAutoOpenedLinkOpensInATaskOfItsOwn() {
        val deezer = "https://www.deezer.com/track/14408104"
        assertTrue(LinkOut.open(activity, deezer, ownTask = true))
        val opened = checkNotNull(shadowOf(activity).nextStartedActivity)
        assertEquals(Uri.parse(deezer), opened.data)
        assertTrue(opened.flags and Intent.FLAG_ACTIVITY_NEW_TASK != 0)
        assertNull("boppin doesn't take it, so Android picks", opened.`package`)
    }

    @Test
    fun aLinkInCapitalsOpensToo() {
        LinkOut.open(activity, "HTTPS://WWW.DEEZER.COM/track/14408104?Utm=Chat")
        assertEquals(
            Uri.parse("https://www.deezer.com/track/14408104?Utm=Chat"),
            checkNotNull(shadowOf(activity).nextStartedActivity).data
        )
    }

    private fun installed(packageName: String, host: String?) {
        val activity = ComponentName(packageName, "$packageName.Main")
        val takes = IntentFilter(Intent.ACTION_VIEW)
        takes.addCategory(Intent.CATEGORY_DEFAULT)
        takes.addCategory(Intent.CATEGORY_BROWSABLE)
        takes.addDataScheme("https")
        if (host != null) takes.addDataAuthority(host, null)
        with(shadowOf(app.packageManager)) {
            addActivityIfNotPresent(activity)
            addIntentFilterForActivity(activity, takes)
        }
    }

    private fun packageNamedFor(url: String): String? {
        assertTrue(LinkOut.open(activity, url))
        return checkNotNull(shadowOf(activity).nextStartedActivity).`package`
    }

    @Test
    fun aLinkBoppinTakesItselfNamesTheOtherAppAndroidWouldPick() {
        installed("de.music", BoppinLinkAddresses.HOST)
        assertEquals("de.music", packageNamedFor(BOPPINS_OWN))
    }

    @Test
    fun aLinkOnlyBoppinTakesNamesTheBrowser() {
        installed("de.browser", host = null)
        assertEquals("de.browser", packageNamedFor(BOPPINS_OWN))
    }

    @Test
    fun aLinkOnlyBoppinTakesOpensNothingWhereThereIsNoBrowser() {
        assertFalse(LinkOut.open(activity, BOPPINS_OWN))
        assertNull(shadowOf(activity).nextStartedActivity)
    }
}
