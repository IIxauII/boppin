package de.boppin

import android.app.Activity
import android.content.ComponentName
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

    @Test
    fun withNoAddressAddedItIsOff() {
        assertEquals(OpenByDefault.State.Off, openByDefault(added = emptySet()).state)
    }

    @Test
    fun boppinsOwnVerifiedAddressCountsForNothing() {
        val states = LinkStates(mapOf(BoppinLinkAddresses.HOST to DOMAIN_STATE_VERIFIED), linkHandlingAllowed = true)
        assertEquals(OpenByDefault.State.Off, OpenByDefault(states) { emptyList() }.state)
    }

    @Test
    fun withSomeAddressesAddedOneStepIsLeft() {
        assertEquals(OpenByDefault.State.OneStepLeft, openByDefault(added = setOf("tidal.com")).state)
        assertEquals(OpenByDefault.State.OneStepLeft, openByDefault(added = everyLinkHost - "tidal.com").state)
    }

    @Test
    fun withEveryAddressAddedItIsOn() {
        assertEquals(OpenByDefault.State.On, openByDefault(added = everyLinkHost).state)
    }

    @Test
    fun anAddressAnInstalledMusicAppKeepsIsNotWaitedFor() {
        val youTubeMusic = otherApp("music.youtube.com", DOMAIN_STATE_VERIFIED)
        val withoutIt = everyLinkHost - "music.youtube.com"
        assertEquals(OpenByDefault.State.On, openByDefault(withoutIt, youTubeMusic).state)
        assertEquals(OpenByDefault.State.OneStepLeft, openByDefault(withoutIt - "tidal.com", youTubeMusic).state)
    }

    @Test
    fun anAddressUnderAnInstalledMusicAppsWildcardIsNotWaitedForEither() {
        val wildcard = otherApp("*.tidal.com", DOMAIN_STATE_VERIFIED)
        assertEquals(OpenByDefault.State.OneStepLeft, openByDefault(everyLinkHost - "tidal.com", wildcard).state)
        val deezer = otherApp("*.deezer.com", DOMAIN_STATE_VERIFIED)
        assertEquals(OpenByDefault.State.On, openByDefault(everyLinkHost - "www.deezer.com", deezer).state)
    }

    @Test
    fun anAddressAnotherAppCouldGiveUpIsStillToAdd() {
        val withoutTidal = everyLinkHost - "tidal.com"
        for (tidal in listOf(
            otherApp("tidal.com", DOMAIN_STATE_NONE),
            otherApp("tidal.com", DOMAIN_STATE_SELECTED),
            otherApp("tidal.com", DOMAIN_STATE_VERIFIED, linkHandlingAllowed = false)
        )) {
            assertEquals(OpenByDefault.State.OneStepLeft, openByDefault(withoutTidal, tidal).state)
        }
    }

    @Test
    fun withBoppinsLinksSwitchedOffInAndroidsSettingsItIsOff() {
        val states = LinkStates(everyLinkHost.associateWith { DOMAIN_STATE_SELECTED }, linkHandlingAllowed = false)
        val openByDefault = OpenByDefault(states) { emptyList() }
        assertEquals(OpenByDefault.State.Off, openByDefault.state)
        assertFalse(openByDefault.isAdded("tidal"))
    }

    @Test
    fun aMusicAppIsAddedOnceEachOfItsAddressesIs() {
        assertFalse(openByDefault(added = setOf("deezer.com")).isAdded("deezer"))
        assertTrue(openByDefault(added = setOf("deezer.com", "www.deezer.com")).isAdded("deezer"))
        assertTrue(openByDefault(added = setOf("*.bandcamp.com")).isAdded("bandcamp"))
    }

    @Test
    fun aMusicAppThatKeepsItsOwnLinksIsNotAdded() {
        val youTubeMusic = otherApp("music.youtube.com", DOMAIN_STATE_VERIFIED)
        assertFalse(openByDefault(everyLinkHost - "music.youtube.com", youTubeMusic).isAdded("youtube"))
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

    private fun assertOpened(page: String, by: Activity) {
        val opened = checkNotNull(shadowOf(by).nextStartedActivity)
        assertEquals(page, opened.action)
        assertEquals(Uri.parse("package:${by.packageName}"), opened.data)
    }
}
