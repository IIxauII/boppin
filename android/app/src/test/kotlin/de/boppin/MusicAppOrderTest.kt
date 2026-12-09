package de.boppin

import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

private fun link(id: String) = MusicAppLink(id, id, "https://example.com/$id", real = true)

class MusicAppOrderTest {
    // Each case's order once the Saved music app has moved to the front is what it shows, then what is under More
    // apps: cut at `shown`, that order gives the two back.
    @Test
    fun theMusicAppsAreCutAtShownAsTheOrderRuleCasesSay() {
        val cases = Answers.file("catalog/cases/saved-music-app-first.json").getValue("cases").jsonArray.map { it.jsonObject }
        assertTrue(cases.size >= 11)
        for (case in cases) {
            val shows = case.getValue("shows").jsonArray.map { it.jsonPrimitive.content }
            val moreApps = case.getValue("moreApps").jsonArray.map { it.jsonPrimitive.content }
            val shown = case.getValue("shown").jsonPrimitive.int
            val order = MusicAppOrder((shows + moreApps).map(::link), shown)
            assertEquals("$shows + $moreApps cut at $shown", shows, order.shown.map { it.id })
            assertEquals("$shows + $moreApps cut at $shown", moreApps, order.more.map { it.id })
        }
    }

    @Test
    fun aMusicAppNoBoppinAppKnowsKeepsItsPlaceBeforeTheCut() {
        val order = MusicAppOrder(Answers.bop("bop/answers/by-hand/v1/bops/unknown-music-app.json"))
        assertEquals(listOf("spotify", "napster", "youtube", "amazon", "apple"), order.shown.map { it.id })
        assertEquals(listOf("deezer", "tidal", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"), order.more.map { it.id })
    }

    @Test
    fun aShownBeyondTheListShowsEveryMusicAppAndNoneBehindMoreApps() {
        val order = MusicAppOrder(listOf("spotify", "deezer").map(::link), shown = 5)
        assertEquals(listOf("spotify", "deezer"), order.shown.map { it.id })
        assertTrue(order.more.isEmpty())
    }

    @Test
    fun aShownBelowNoneShowsNoneAndEveryMusicAppBehindMoreApps() {
        val order = MusicAppOrder(listOf("spotify", "deezer").map(::link), shown = -1)
        assertTrue(order.shown.isEmpty())
        assertEquals(listOf("spotify", "deezer"), order.more.map { it.id })
    }
}
