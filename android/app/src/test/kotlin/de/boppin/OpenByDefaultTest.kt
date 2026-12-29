package de.boppin

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.ContextWrapper
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.verify.domain.DomainVerificationUserState.DOMAIN_STATE_NONE
import android.content.pm.verify.domain.DomainVerificationUserState.DOMAIN_STATE_SELECTED
import android.content.pm.verify.domain.DomainVerificationUserState.DOMAIN_STATE_VERIFIED
import android.net.Uri
import android.provider.Settings
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf

@RunWith(RobolectricTestRunner::class)
class OpenByDefaultTest {
    private fun otherApp(host: String, state: Int, linkHandlingAllowed: Boolean = true) =
        LinkStates(mapOf(host to state), linkHandlingAllowed)

    private fun someMissing(added: Set<String>, vararg otherApps: LinkStates) =
        openByDefault(added, *otherApps).someMissing

    @Test
    fun boppinsOwnVerifiedAddressCountsForNothing() {
        val states = LinkStates(mapOf(BoppinLinkAddresses.HOST to DOMAIN_STATE_VERIFIED), linkHandlingAllowed = true)
        assertEquals(emptySet<String>(), OpenByDefault(states) { emptyList() }.added)
    }

    @Test
    fun anAddressNotAddedIsMissing() {
        assertTrue(someMissing(added = setOf("tidal.com")))
        assertTrue(someMissing(added = everyLinkHost - "tidal.com"))
        assertFalse(someMissing(added = everyLinkHost))
    }

    @Test
    fun anAddressAnInstalledMusicAppKeepsIsNotMissing() {
        val youTubeMusic = otherApp("music.youtube.com", DOMAIN_STATE_VERIFIED)
        val withoutIt = everyLinkHost - "music.youtube.com"
        assertFalse(someMissing(withoutIt, youTubeMusic))
        assertTrue(someMissing(withoutIt - "tidal.com", youTubeMusic))
    }

    @Test
    fun anAddressUnderAnInstalledMusicAppsWildcardIsNotMissingEither() {
        val deezer = otherApp("*.deezer.com", DOMAIN_STATE_VERIFIED)
        assertFalse(someMissing(everyLinkHost - setOf("deezer.com", "www.deezer.com"), deezer))
        assertTrue(someMissing(everyLinkHost - "tidal.com", deezer))
    }

    @Test
    fun aWildcardDoesNotMatchADifferentDomainSharingItsSuffix() {
        val fakeTidal = otherApp("*.idal.com", DOMAIN_STATE_VERIFIED)
        val fakeDeezer = otherApp("*.eezer.com", DOMAIN_STATE_VERIFIED)
        assertTrue(someMissing(everyLinkHost - "tidal.com", fakeTidal))
        assertTrue(someMissing(everyLinkHost - setOf("deezer.com", "www.deezer.com"), fakeDeezer))
    }

    @Test
    fun anAddressAnotherAppCouldGiveUpIsMissing() {
        val withoutTidal = everyLinkHost - "tidal.com"
        for (tidal in listOf(
            otherApp("tidal.com", DOMAIN_STATE_NONE),
            otherApp("tidal.com", DOMAIN_STATE_SELECTED),
            otherApp("tidal.com", DOMAIN_STATE_VERIFIED, linkHandlingAllowed = false)
        )) {
            assertTrue(someMissing(withoutTidal, tidal))
        }
    }

    @Test
    fun withBoppinsLinksSwitchedOffInAndroidsSettingsNoneCountsAsAdded() {
        assertEquals(emptySet<String>(), openByDefault(everyLinkHost, linkHandlingAllowed = false).added)
    }

    @Test
    fun androidsPageForBoppinsLinksIsOpened() {
        val activity = Robolectric.buildActivity(Activity::class.java).create().get()
        OpenByDefault.openAndroidsPage(activity)
        assertOpened(Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS, by = activity)
    }

    @Test
    fun onAPhoneWithoutThatPageBoppinsAppInfoIsOpened() {
        val app = RuntimeEnvironment.getApplication()
        val appInfo = ComponentName("de.settings", "de.settings.AppInfo")
        with(shadowOf(app.packageManager)) {
            addActivityIfNotPresent(appInfo)
            addIntentFilterForActivity(
                appInfo,
                IntentFilter(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    addCategory(Intent.CATEGORY_DEFAULT)
                    addDataScheme("package")
                }
            )
        }
        shadowOf(app).checkActivities(true)
        val activity = Robolectric.buildActivity(Activity::class.java).create().get()
        OpenByDefault.openAndroidsPage(activity)
        assertOpened(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, by = activity)
    }

    @Test
    fun securityExceptionFallsBackToAppInfoAndUnavailableFallbackDoesNotCrash() {
        val app = RuntimeEnvironment.getApplication()
        val started = mutableListOf<Intent>()
        val securityOnFirst =
            object : ContextWrapper(app) {
                override fun startActivity(intent: Intent) {
                    if (intent.action == Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS) throw SecurityException("denied")
                    started += intent
                }
            }
        OpenByDefault.openAndroidsPage(securityOnFirst)
        assertEquals(listOf(Settings.ACTION_APPLICATION_DETAILS_SETTINGS), started.map { it.action })

        val alwaysFails =
            object : ContextWrapper(app) {
                override fun startActivity(intent: Intent) {
                    if (intent.action == Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS) {
                        throw ActivityNotFoundException("missing")
                    }
                    throw SecurityException("denied")
                }
            }
        OpenByDefault.openAndroidsPage(alwaysFails)
    }

    private fun assertOpened(page: String, by: Activity) {
        val opened = checkNotNull(shadowOf(by).nextStartedActivity)
        assertEquals(page, opened.action)
        assertEquals(Uri.parse("package:${by.packageName}"), opened.data)
    }
}
