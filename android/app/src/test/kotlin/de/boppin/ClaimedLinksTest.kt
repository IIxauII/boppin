package de.boppin

import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.w3c.dom.Element
import java.io.File
import javax.xml.parsers.DocumentBuilderFactory

/**
 * Which of boppin.de's addresses the boppin app takes, as Android resolves a tap on one and as the app reads it. On
 * Android 14, whose claim Robolectric reads as Android does; Robolectric reads no `uri-relative-filter-group`, so Android
 * 15's claim is pinned here as written, and the UI test `ClaimedLinksTest` sees Android resolve it.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class ClaimedLinksTest {
    private val app = RuntimeEnvironment.getApplication()

    private fun opensIn(address: String): String? {
        val tap = Intent(Intent.ACTION_VIEW, Uri.parse(address)).addCategory(Intent.CATEGORY_BROWSABLE)
        val opens = app.packageManager.queryIntentActivities(tap, PackageManager.MATCH_DEFAULT_ONLY).singleOrNull()?.activityInfo ?: return null
        return opens.targetActivity ?: opens.name
    }

    private fun on(alias: String): Boolean = app.packageManager.getActivityInfo(ComponentName(app, "de.boppin.$alias"), PackageManager.MATCH_DISABLED_COMPONENTS).enabled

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

    /** Android 14 and lower claim the address whatever its query: the app shows the Bop page, as the browser would. */
    @Test
    fun upToAndroid14AnAddressWithItsBrowserMeaningOpensInTheApp() {
        assertTrue(on("ClaimedLinkTakingEveryQuery"))
        assertFalse(on("ClaimedLinkLeavingAQueryOut"))
        assertEquals(MainActivity::class.java.name, opensIn("https://boppin.de/s/Ab3dE9xZ?made=1"))
    }

    @Test
    @Config(sdk = [35])
    fun fromAndroid15TheClaimThatLeavesAQueryOutIsOn() {
        assertTrue(on("ClaimedLinkLeavingAQueryOut"))
        assertFalse(on("ClaimedLinkTakingEveryQuery"))
    }

    /**
     * From Android 15 the claim leaves a query out, as Apple's claim file does: a group blocks the short link with each
     * query, and one allows it with any other. The path is in each, as Android matches a path outside the groups first.
     */
    @Test
    fun fromAndroid15TheClaimLeavesAnAddressWithItsBrowserMeaningToTheBrowser() {
        val manifest = DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(File("src/main/AndroidManifest.xml"))
        val aliases = manifest.getElementsByTagName("activity-alias")
        val alias = (0 until aliases.length).map { aliases.item(it) as Element }.single { it.getAttribute("android:name") == ".ClaimedLinkLeavingAQueryOut" }
        val filterData = alias.getElementsByTagName("intent-filter").item(0).childNodes
        val outside = (0 until filterData.length).map { filterData.item(it) }.filterIsInstance<Element>().filter { it.tagName == "data" }
        assertEquals("no path outside the groups", listOf("https", "boppin.de"), outside.map { it.getAttribute("android:scheme") + it.getAttribute("android:host") })
        val groups = alias.getElementsByTagName("uri-relative-filter-group")
        val written =
            (0 until groups.length).map { index ->
                val group = groups.item(index) as Element
                val data = group.getElementsByTagName("data")
                val each = (0 until data.length).map { data.item(it) as Element }
                Triple(group.getAttribute("android:allow"), each.joinToString { it.getAttribute("android:pathPattern") }, each.joinToString("") { it.getAttribute("android:queryAdvancedPattern") })
            }
        assertEquals(
            listOf(
                Triple("false", "/s/........, ", "music-app=.+"),
                Triple("false", "/s/........, ", "made=.+"),
                Triple("false", "/s/........, ", "show=.+"),
                Triple("true", "/s/........", ""),
            ),
            written,
        )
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

    /** A query no browser would decode is read as it came, rather than ending the boppin app. */
    @Test
    fun aBrokenEscapeInTheQueryIsReadAsItCame() {
        assertEquals(ClaimedLink("Ab3dE9xZ", browserOnly = false), ClaimedLink.of("https://boppin.de/s/Ab3dE9xZ?x=%"))
        assertEquals(ClaimedLink("Ab3dE9xZ", browserOnly = true), ClaimedLink.of("https://boppin.de/s/Ab3dE9xZ?made=%zz"))
        assertEquals(ClaimedLink("Ab3dE9xZ", browserOnly = false), ClaimedLink.of("https://boppin.de/s/Ab3dE9xZ?%=deezer"))
    }

    /** A name is read decoded, as boppin.de's page reads it. */
    @Test
    fun anEscapedNameWithItsBrowserMeaningIsReadAsBrowserOnly() {
        assertEquals(ClaimedLink("Ab3dE9xZ", browserOnly = true), ClaimedLink.of("https://boppin.de/s/Ab3dE9xZ?music%2Dapp=deezer"))
        assertEquals(ClaimedLink("Ab3dE9xZ", browserOnly = true), ClaimedLink.of("https://boppin.de/s/Ab3dE9xZ?utm=chat&%6Dade=1"))
    }
}
