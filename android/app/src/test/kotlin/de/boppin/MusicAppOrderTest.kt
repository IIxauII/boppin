package de.boppin

import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

private fun link(id: String) = MusicAppLink(id, id, "https://example.com/$id", real = true)

class MusicAppOrderTest {
    @Test
    fun theSavedMusicAppGoesFirstThenTheMusicAppsAreCutAtShownAsTheOrderRuleCasesSay() {
        val cases = RuleCases.android("catalog/cases/saved-music-app-first.json")
        assertTrue(cases.size >= 11)
        for (case in cases) {
            val saved = (case.getValue("savedMusicApp") as? JsonPrimitive)?.contentOrNull
            val workerOrder = case.getValue("workerOrder").jsonArray.map { it.jsonPrimitive.content }
            val shown = case.getValue("shown").jsonPrimitive.int
            val order = MusicAppOrder(workerOrder.map(::link), shown, saved)
            val said = "${saved ?: "none"} saved, $workerOrder cut at $shown"
            assertEquals(
                said,
                case.getValue("shows").jsonArray.map { it.jsonPrimitive.content },
                order.shown.map { it.id }
            )
            assertEquals(
                said,
                case.getValue("moreApps").jsonArray.map { it.jsonPrimitive.content },
                order.more.map { it.id }
            )
            assertEquals(
                said,
                case.getValue("marks").jsonArray.map { it.jsonPrimitive.content },
                order.marksOnMore.map { it.id }
            )
        }
    }

    @Test
    fun theSavedMusicAppMovesToTheFrontOfABopsMusicApps() {
        val order = MusicAppOrder(Answers.bop("bop/answers/saved/v1/bops/new-song.json"), saved = "tidal")
        assertEquals(listOf("tidal", "spotify", "youtube", "amazon", "apple"), order.shown.map { it.id })
        assertEquals("deezer", order.more.first().id)
    }

    @Test
    fun aMusicAppNoBoppinAppKnowsKeepsItsPlaceBeforeTheCut() {
        val order = MusicAppOrder(Answers.bop("bop/answers/by-hand/v1/bops/unknown-music-app.json"), saved = null)
        assertEquals(listOf("spotify", "napster", "youtube", "amazon", "apple"), order.shown.map { it.id })
        assertEquals(
            listOf("deezer", "tidal", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"),
            order.more.map { it.id }
        )
    }

    @Test
    fun aShownBeyondTheListShowsEveryMusicAppAndNoneBehindMoreApps() {
        val order = MusicAppOrder(listOf("spotify", "deezer").map(::link), shown = 5, saved = null)
        assertEquals(listOf("spotify", "deezer"), order.shown.map { it.id })
        assertTrue(order.more.isEmpty())
    }

    @Test
    fun aShownBelowNoneShowsNoneAndEveryMusicAppBehindMoreApps() {
        val order = MusicAppOrder(listOf("spotify", "deezer").map(::link), shown = -1, saved = null)
        assertTrue(order.shown.isEmpty())
        assertEquals(listOf("spotify", "deezer"), order.more.map { it.id })
    }
}
