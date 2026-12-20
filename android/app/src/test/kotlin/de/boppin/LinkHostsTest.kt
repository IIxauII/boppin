package de.boppin

import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class LinkHostsTest {
    @Test
    fun aLinkIsOnAMusicAppsLinkHostsAsTheRuleCasesSay() {
        val cases = RuleCases.android("catalog/cases/link-hosts.json")
        assertTrue(cases.size > 20)
        for (case in cases) {
            val link = case.getValue("link").jsonPrimitive.content
            val musicApp = case.getValue("musicApp").jsonPrimitive.content
            assertEquals(
                "$link on $musicApp's",
                case.getValue("onItsHosts").jsonPrimitive.boolean,
                LinkHosts.has(link, musicApp)
            )
        }
    }
}
