package de.boppin

import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.w3c.dom.Element
import java.io.File
import javax.xml.parsers.DocumentBuilderFactory

/** Which of boppin.de's addresses the boppin app takes, as Android resolves a tap on one and as the app reads it. */
@RunWith(RobolectricTestRunner::class)
class ClaimedLinksTest {
    private fun opensIn(address: String): String? {
        val tap = Intent(Intent.ACTION_VIEW, Uri.parse(address)).addCategory(Intent.CATEGORY_BROWSABLE)
        return RuntimeEnvironment.getApplication().packageManager.queryIntentActivities(tap, PackageManager.MATCH_DEFAULT_ONLY)
            .singleOrNull()?.activityInfo?.name
    }

    @Test
    fun aBopsShortLinkOpensInTheBoppinApp() {
        assertEquals(MainActivity::class.java.name, opensIn("https://boppin.de/s/Ab3dE9xZ"))
        assertEquals(ClaimedLink("Ab3dE9xZ", browserOnly = false), ClaimedLink.of("https://boppin.de/s/Ab3dE9xZ"))
    }

    @Test
    fun theLiveLinksAndTheLinksPageAreLeftToTheBrowser() {
        for (address in listOf("https://boppin.de/s/Ab3dE9xZ/live", "https://boppin.de/s/Ab3dE9xZ/links")) {
            assertNull(address, opensIn(address))
            assertNull(address, ClaimedLink.of(address))
        }
    }

    @Test
    fun boppinDesOtherPagesAndOtherSitesAreLeftToTheBrowser() {
        for (address in listOf("https://boppin.de/", "https://boppin.de/privacy", "https://boppin.de/s/", "https://boppin.de/s/short", "http://boppin.de/s/Ab3dE9xZ", "https://example.com/s/Ab3dE9xZ")) {
            assertNull(address, opensIn(address))
            assertNull(address, ClaimedLink.of(address))
        }
    }

    /**
     * From Android 15 the claim leaves a query out, as Apple's claim file does. Robolectric reads no
     * `uri-relative-filter-group`, so the groups are pinned here as written, and the UI test `ClaimedLinksTest` sees
     * Android resolve them.
     */
    @Test
    fun fromAndroid15TheClaimLeavesAnAddressWithItsBrowserMeaningToTheBrowser() {
        val manifest = DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(File("src/main/AndroidManifest.xml"))
        val groups = manifest.getElementsByTagName("uri-relative-filter-group")
        val left =
            (0 until groups.length).map { index ->
                val group = groups.item(index) as Element
                assertEquals("false", group.getAttribute("android:allow"))
                val data = group.getElementsByTagName("data")
                assertEquals(1, data.length)
                (data.item(0) as Element).getAttribute("android:queryAdvancedPattern")
            }
        assertEquals(listOf("music-app=.+", "made=.+", "show=.+"), left)
    }

    /** Android 14 and lower claim the address whatever its query: the app shows the Bop page, as the browser would. */
    @Test
    @Config(sdk = [34])
    fun upToAndroid14AnAddressWithItsBrowserMeaningOpensInTheApp() {
        assertEquals(MainActivity::class.java.name, opensIn("https://boppin.de/s/Ab3dE9xZ?made=1"))
    }

    @Test
    fun anAddressWithItsBrowserMeaningIsReadAsBrowserOnly() {
        for (name in listOf("music-app", "made", "show")) {
            assertEquals(name, ClaimedLink("Ab3dE9xZ", browserOnly = true), ClaimedLink.of("https://boppin.de/s/Ab3dE9xZ?$name=deezer"))
        }
        assertEquals(ClaimedLink("Ab3dE9xZ", browserOnly = false), ClaimedLink.of("https://boppin.de/s/Ab3dE9xZ?made="))
        assertEquals(ClaimedLink("Ab3dE9xZ", browserOnly = false), ClaimedLink.of("https://boppin.de/s/Ab3dE9xZ?made"))
        assertEquals(ClaimedLink("Ab3dE9xZ", browserOnly = false), ClaimedLink.of("https://boppin.de/s/Ab3dE9xZ?utm=chat"))
    }
}
