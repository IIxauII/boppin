package de.boppin

import android.app.Activity
import android.content.Intent
import android.net.Uri
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

private const val DEEZERS_REAL_LINK = "https://www.deezer.com/track/14408104"
private const val BOPPINS_OWN = "https://boppin.de/s/Ab3dE9xZ"

@RunWith(RobolectricTestRunner::class)
class LinkOutTest {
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
    fun aMusicAppsLinkIsHandedOverAsItCame() {
        installed("de.browser", host = null)
        val spotify = Answers.bop("bop/answers/saved/v1/bops/new-song.json").musicApps.first()
        LinkOut.open(activity, spotify.url)
        assertEquals(
            Uri.parse("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"),
            checkNotNull(shadowOf(activity).nextStartedActivity).data
        )
    }

    @Test
    fun anAutoOpenedLinkOpensInATaskOfItsOwn() {
        installed("de.music", "www.deezer.com")
        assertTrue(LinkOut.open(activity, DEEZERS_REAL_LINK, ownTask = true))
        val opened = checkNotNull(shadowOf(activity).nextStartedActivity)
        assertEquals(Uri.parse(DEEZERS_REAL_LINK), opened.data)
        assertTrue(opened.flags and Intent.FLAG_ACTIVITY_NEW_TASK != 0)
        assertEquals("de.music", opened.`package`)
    }

    @Test
    fun aLinkBoppinDoesNotTakeIsAndroidsToPickAnAppFor() {
        installed("de.browser", host = null)
        assertNull(packageNamedFor(Boppin.SOURCE_CODE))
    }

    @Test
    fun aLinkInCapitalsOpensToo() {
        installed("de.browser", host = null)
        LinkOut.open(activity, "HTTPS://WWW.DEEZER.COM/track/14408104?Utm=Chat")
        assertEquals(
            Uri.parse("https://www.deezer.com/track/14408104?Utm=Chat"),
            checkNotNull(shadowOf(activity).nextStartedActivity).data
        )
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
    fun aLinkOnAnyHostBoppinDeclaresIsNeverOpenedBackIntoBoppin() {
        installed("de.browser", host = null)
        for (link in linksOnEveryLinkHost()) assertEquals(link, "de.browser", packageNamedFor(link))
    }

    @Test
    fun steppingAsideNamesTheDefaultBrowserEvenWhereTheMusicAppTakesTheLink() {
        installed("de.another", host = null)
        installed("de.browser", host = null)
        makeTheDefaultBrowser("de.browser")
        installed("de.music", "www.deezer.com")
        assertTrue(LinkOut.openInTheBrowser(activity, DEEZERS_REAL_LINK))
        val opened = checkNotNull(shadowOf(activity).nextStartedActivity)
        assertEquals(Uri.parse(DEEZERS_REAL_LINK), opened.data)
        assertEquals("de.browser", opened.`package`)
        assertTrue(opened.flags and Intent.FLAG_ACTIVITY_NEW_TASK != 0)
    }

    @Test
    fun aLinkOnlyBoppinTakesOpensNothingWhereThereIsNoBrowser() {
        assertFalse(LinkOut.open(activity, BOPPINS_OWN))
        assertFalse(LinkOut.openInTheBrowser(activity, BOPPINS_OWN))
        assertNull(shadowOf(activity).nextStartedActivity)
    }

    @Test
    fun nonHttpsAndHostlessAddressesAreRefusedWithoutOpeningAnything() {
        installed("de.browser", host = null)
        val refused = listOf(
            "tel:+49123456789",
            "sms:+49123456789",
            "mailto:person@example.com",
            "file:///etc/passwd",
            "javascript:alert(1)",
            "content://de.boppin.covers/Ab3dE9xZ.jpg",
            "intent:#Intent;scheme=https;package=de.browser;end",
            "spotify:track:4uLU6hMCjMI75M1A2tKUQC",
            "http://example.com/track/1",
            "https://",
            "https:///track/1",
            "https:example.com",
            "https://open.spotify.com:443/track/1",
            "https://open.spotify.com:8443/track/1",
            "https://evil@open.spotify.com/track/1",
            "https://@open.spotify.com/track/1",
            "https://u:p@open.spotify.com/track/1",
            "https://evil.example\\@open.spotify.com/track/1",
            "  https://www.deezer.com/track/14408104",
            ""
        )
        for (url in refused) {
            assertFalse("open $url", LinkOut.open(activity, url))
            assertFalse("openInTheBrowser $url", LinkOut.openInTheBrowser(activity, url))
            assertNull(url, shadowOf(activity).nextStartedActivity)
        }
    }
}
