package de.boppin

import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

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
                isOnLinkHost(link, musicApp)
            )
        }
    }

    @Test
    fun inADebugBuildTheStandInStandsForAnyMusicAppsLinkHost() {
        assertTrue(isOnLinkHost("https://$STAND_IN_LINK_HOST/track/1", "deezer"))
        assertFalse(isOnLinkHost("https://stand-in.test/track/1", "deezer"))
    }

    @Test
    fun rejectsCustomPortsAndMalformedHostnames() {
        assertFalse(isOnLinkHost("https://open.spotify.com:8443/track/1", "spotify"))
        assertFalse(isOnLinkHost("https://open.spotify.com:443/track/1", "spotify"))
        assertFalse(isOnLinkHost("https://.bandcamp.com/track/a", "bandcamp"))
        assertFalse(isOnLinkHost("https://.a.bandcamp.com/track/a", "bandcamp"))
        assertFalse(isOnLinkHost("https://a..bandcamp.com/track/a", "bandcamp"))
        assertFalse(isOnLinkHost("https://.open.spotify.com/track/1", "spotify"))
        assertFalse(isOnLinkHost("https://open..spotify.com/track/1", "spotify"))
        assertTrue(isOnLinkHost("https://artist.bandcamp.com/track/a", "bandcamp"))
    }
}
