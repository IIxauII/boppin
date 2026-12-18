package de.boppin

import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import java.io.File
import javax.xml.parsers.DocumentBuilderFactory
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.w3c.dom.Element

/**
 * Which of boppin.de's addresses the boppin app takes, as Android resolves a tap on one and as the app reads it. On
 * Android 14, whose claim Robolectric reads as Android does; Robolectric reads no `uri-relative-filter-group`, so Android
 * 15's claim is read against the rule cases in `../libs/bop/test/boppin-link-addresses.test.ts`, and the UI test
 * `ClaimedLinksTest` sees Android resolve it.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class ClaimedLinksTest {
    private val app = RuntimeEnvironment.getApplication()

    private fun opensIn(address: String): String? {
        val tap = Intent(Intent.ACTION_VIEW, Uri.parse(address)).addCategory(Intent.CATEGORY_BROWSABLE)
        val opens =
            app.packageManager
                .queryIntentActivities(tap, PackageManager.MATCH_DEFAULT_ONLY)
                .singleOrNull()
                ?.activityInfo
                ?: return null
        return opens.targetActivity ?: opens.name
    }

    private fun on(alias: String): Boolean = app.packageManager.getActivityInfo(
        ComponentName(app, "de.boppin.$alias"),
        PackageManager.MATCH_DISABLED_COMPONENTS
    ).enabled

    @Test
    fun aBopsShortLinkOpensInTheBoppinApp() {
        assertEquals(MainActivity::class.java.name, opensIn("https://boppin.de/s/Ab3dE9xZ"))
        assertEquals(ClaimedLink("Ab3dE9xZ", browserOnly = false), ClaimedLink.of("https://boppin.de/s/Ab3dE9xZ"))
    }

    /** What the boppin app makes of an address, and whether Android 14, which takes every query, hands it over. */
    @Test
    fun boppinLinkAddressesFollowTheRuleCases() {
        val cases = RuleCases.android("bop/cases/boppin-link-addresses.json")
        assertTrue(cases.size > 20)
        for (case in cases) {
            val address = case.getValue("address").jsonPrimitive.content
            val link = ClaimedLink.of(address)
            val read =
                when {
                    link == null -> "left to the browser"
                    link.browserOnly -> "opened without Auto-open"
                    else -> "claimed"
                }
            assertEquals(address, case.getValue("is").jsonPrimitive.content, read)
            assertEquals(address, link?.let { MainActivity::class.java.name }, opensIn(address))
        }
    }

    @Test
    fun upToAndroid14TheClaimThatTakesEveryQueryIsOn() {
        assertTrue(on("ClaimedLinkTakingEveryQuery"))
        assertFalse(on("ClaimedLinkLeavingAQueryOut"))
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
        val manifest =
            DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(File("src/main/AndroidManifest.xml"))
        val aliases = manifest.getElementsByTagName("activity-alias")
        val alias =
            (0 until aliases.length).map {
                aliases.item(it) as Element
            }.single { it.getAttribute("android:name") == ".ClaimedLinkLeavingAQueryOut" }
        val filterData = alias.getElementsByTagName("intent-filter").item(0).childNodes
        val outside =
            (0 until filterData.length).map { filterData.item(it) }.filterIsInstance<Element>().filter {
                it.tagName == "data"
            }
        assertEquals(
            "no path outside the groups",
            listOf("https", "boppin.de"),
            outside.map { it.getAttribute("android:scheme") + it.getAttribute("android:host") }
        )
        val groups = alias.getElementsByTagName("uri-relative-filter-group")
        val written =
            (0 until groups.length).map { index ->
                val group = groups.item(index) as Element
                val data = group.getElementsByTagName("data")
                val each = (0 until data.length).map { data.item(it) as Element }
                Triple(
                    group.getAttribute("android:allow"),
                    each.joinToString { it.getAttribute("android:pathPattern") },
                    each.joinToString("") { it.getAttribute("android:queryAdvancedPattern") }
                )
            }
        val path = "/${BoppinLinkAddresses.BOP_PAGE_FOLDER}/" + ".".repeat(BoppinLinkAddresses.SHARE_ID_LENGTH)
        assertEquals(
            BoppinLinkAddresses.BROWSER_MEANING.map { Triple("false", "$path, ", "$it=.+") } + Triple("true", path, ""),
            written
        )
    }

    /** A query no browser would decode is read as it came, rather than ending the boppin app. */
    @Test
    fun aBrokenEscapeInTheQueryIsReadAsItCame() {
        assertEquals(ClaimedLink("Ab3dE9xZ", browserOnly = false), ClaimedLink.of("https://boppin.de/s/Ab3dE9xZ?x=%"))
        assertEquals(
            ClaimedLink("Ab3dE9xZ", browserOnly = true),
            ClaimedLink.of("https://boppin.de/s/Ab3dE9xZ?made=%zz")
        )
        assertEquals(
            ClaimedLink("Ab3dE9xZ", browserOnly = false),
            ClaimedLink.of("https://boppin.de/s/Ab3dE9xZ?%=deezer")
        )
    }
}
