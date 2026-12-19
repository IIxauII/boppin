package de.boppin

import java.io.IOException
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.OkHttpClient
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MusicAppsTest {
    private fun listed(path: String): MusicAppsOutcome =
        Answers.serving(Answers.response(path)) { api, _ -> api.musicApps() }

    @Test
    fun theMusicAppsAreListedInTheWorkersOrderForTheCountry() {
        val listed = listed("catalog/answers/saved/v1/music-apps/FR.json")
        assertTrue("refused: $listed", listed is MusicAppsOutcome.Listed)
        val musicApps = (listed as MusicAppsOutcome.Listed).musicApps
        assertEquals(5, musicApps.shown)
        assertEquals(listOf("spotify", "deezer", "youtube"), musicApps.musicApps.take(3).map { it.id })
        assertEquals(MusicApp("youtube", "YouTube Music"), musicApps.musicApps[2])
    }

    @Test
    fun everySavedMusicAppsAnswerIsListed() {
        val files = Answers.files("catalog/answers/saved/v1/music-apps")
        assertTrue(files.size >= 2)
        for (file in files) {
            val listed = listed(file)
            assertEquals(file, 11, (listed as? MusicAppsOutcome.Listed)?.musicApps?.musicApps?.size)
        }
    }

    @Test
    fun theMusicAppsAreAskedForWithBoppinsUserAgent() {
        Answers.serving(Answers.response("catalog/answers/saved/v1/music-apps/DE.json")) { api, server ->
            api.musicApps()
            val request = server.takeRequest()
            assertEquals("GET", request.method)
            assertEquals("/api/v1/music-apps", request.url.encodedPath)
            assertEquals(Boppin.USER_AGENT, request.headers["User-Agent"])
        }
    }

    @Test
    fun theMusicAppListIsReadWholeOrNotAtAllAsTheRuleCasesSay() {
        val cases = RuleCases.android("catalog/cases/reading-the-music-app-list.json")
        assertTrue(cases.size >= 15)
        for (case in cases) {
            val expected =
                when (case.getValue("then").jsonPrimitive.content) {
                    "the list" -> MusicAppsOutcome.Listed(musicApps(case.getValue("reads").jsonObject))
                    else -> MusicAppsOutcome.Refused(RuleCases.refusalInItsPlace(case))
                }
            assertEquals(RuleCases.has(case), expected, musicAppsOutcome(RuleCases.answer(case)))
        }
    }

    private fun musicApps(reads: JsonObject): MusicApps = MusicApps(
        shown = reads.getValue("shown").jsonPrimitive.int,
        musicApps = reads.getValue("musicApps").jsonArray.map { it.jsonObject }.map {
            MusicApp(it.getValue("id").jsonPrimitive.content, it.getValue("name").jsonPrimitive.content)
        }
    )

    @Test
    fun noConnectionIsRefusedAsNoConnection() {
        val client = OkHttpClient.Builder().addInterceptor { throw IOException("offline") }.build()
        val listed = runBlocking { BoppinApi("https://boppin.de", client).musicApps() }
        assertEquals(MusicAppsOutcome.Refused(Refusal.noConnection), listed)
    }

    @Test
    fun anAnswerThatIsntBoppinsIsRefusedAsAMusicAppNotAnswering() {
        val page = Answers.response(403, "<html>Just a moment…</html>", contentType = "text/html")
        val listed = Answers.serving(page) { api, _ -> api.musicApps() }
        assertEquals(MusicAppsOutcome.Refused(Refusal.notBoppinsAnswer), listed)
    }

    @Test
    fun anEndedVersionIsRefusedByItsCode() {
        val listed = listed("paste/answers/by-hand/v1/app-too-old.json")
        assertEquals(MusicAppsOutcome.Refused(Refusal(code = "appTooOld", canRetry = false)), listed)
    }
}
