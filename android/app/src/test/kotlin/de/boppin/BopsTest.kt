package de.boppin

import java.io.IOException
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.OkHttpClient
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private const val RICK_ASTLEY = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"

class BopsTest {
    @Test
    fun aNewSongIsMadeWithEverythingItsBopPageShowsWhileItsLookRuns() {
        val paste = Answers.paste("bop/answers/saved/v1/bops/new-song.json")
        assertTrue("refused: $paste", paste is PasteOutcome.Made)
        val (bop, looking) = paste as PasteOutcome.Made
        assertTrue(looking)
        assertEquals("Ab3dE9xZ", bop.id)
        assertEquals("https://boppin.de/s/Ab3dE9xZ", bop.shortLink)
        assertEquals("Never Gonna Give You Up", bop.title)
        assertEquals("Rick Astley", bop.artist)
        assertEquals("Whenever You Need Somebody", bop.album)
        assertEquals("https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673", bop.cover)
        assertEquals(5, bop.shown)
        assertEquals(
            listOf(
                "spotify",
                "youtube",
                "amazon",
                "apple",
                "deezer",
                "tidal",
                "soundcloud",
                "qobuz",
                "audiomack",
                "bandcamp",
                "qqmusic"
            ),
            bop.musicApps.map { it.id }
        )
        assertEquals(MusicAppLink("spotify", "Spotify", RICK_ASTLEY, real = true), bop.musicApps.first())
        assertEquals(false, bop.musicApps[1].real)
    }

    @Test
    fun everySavedBopIsMade() {
        val files = Answers.files("bop/answers/saved/v1/bops")
        assertEquals(5, files.size)
        for (file in files) {
            val song =
                if (file.endsWith("/store-listing-song.json")) "Blade Runner Blues" else "Never Gonna Give You Up"
            assertEquals(file, song, Answers.bop(file).title)
        }
    }

    @Test
    fun aKnownSongIsMadeWithNoLookRunning() {
        val paste = Answers.paste("bop/answers/saved/v1/bops/known-song.json")
        assertEquals(false, (paste as PasteOutcome.Made).looking)
    }

    @Test
    fun aMusicAppNoBoppinAppKnowsIsTakenAsItComesInItsPlace() {
        val bop = Answers.bop("bop/answers/by-hand/v1/bops/unknown-music-app.json")
        assertEquals(
            MusicAppLink("napster", "Napster", "https://web.napster.com/track/tra.8547471", real = true),
            bop.musicApps[1]
        )
        assertEquals(12, bop.musicApps.size)
    }

    @Test
    fun everySavedRefusalIsReadByItsCodeAndOffersTryAgainOnlyWhereItCanHelp() {
        val files = Answers.files("paste/answers/saved/v1/bops")
        assertEquals(16, files.size)
        val retried = mutableListOf<String>()
        for (file in files) {
            val refusal = Answers.refusal(file)
            assertEquals(file, code(ofFile = file), refusal.code)
            if (refusal.canRetry) retried += refusal.code
        }
        assertEquals(listOf("lookFailed", "musicAppNotAnswering", "pasteLimit"), retried.sorted())
    }

    @Test
    fun aRefusalCarriesItsValuesAndThePasteBoxHint() {
        val refusal = Answers.refusal("paste/answers/saved/v1/bops/not-a-source-music-app.json")
        assertEquals(mapOf("musicApp" to "Tidal"), refusal.values)
        assertEquals("songLink", refusal.pasteInstead?.kind)
        assertEquals(
            listOf("Spotify", "Apple Music", "Deezer", "Audiomack", "QQ Music", "Bandcamp"),
            refusal.pasteInstead?.musicApps?.map { it.name }
        )
    }

    @Test
    fun aSlowMusicAppsAnswerIsMadeAsAnyOther() {
        assertEquals(
            "Never Gonna Give You Up",
            Answers.bop("bop/answers/by-hand/v1/bops/answers-after-20-s.json").title
        )
    }

    @Test
    fun anEndpointTheWorkerDoesntHaveIsARefusalWithoutTryAgain() {
        assertEquals(
            Refusal(code = "noSuchEndpoint", canRetry = false),
            Answers.refusal("paste/answers/saved/v1/no-such-endpoint.json")
        )
    }

    @Test
    fun updateBoppinIsARefusalWithoutTryAgain() {
        assertEquals(
            Refusal(code = "appTooOld", canRetry = false),
            Answers.refusal("paste/answers/by-hand/v1/app-too-old.json")
        )
    }

    @Test
    fun anAnswerThatIsntBoppinsJsonIsAMusicAppNotAnsweringWithTryAgain() {
        val answers = listOf(
            Answers.response(
                403,
                "<!DOCTYPE html><html><head><title>Just a moment...</title></head><body></body></html>",
                "text/html"
            ),
            Answers.response(200, "<html>Sign in to the Wi-Fi</html>", "text/html"),
            Answers.response(500, """{"error":"internal"}"""),
            Answers.response(200, """{"bop":{"id":"Ab3dE9xZ"},"looking":false}"""),
            Answers.response(200, "[]"),
            Answers.response(200, "")
        )
        for (answer in answers) {
            val paste = Answers.serving(answer) { api, _ -> api.makeBop(RICK_ASTLEY) }
            assertEquals(PasteOutcome.Refused(Refusal(code = "musicAppNotAnswering", canRetry = true)), paste)
        }
    }

    @Test
    fun noAnswerAtAllIsNoConnectionWithTryAgain() {
        val offline = OkHttpClient.Builder().addInterceptor { throw IOException("offline") }.build()
        val paste = runBlocking { BoppinApi("https://boppin.de", offline).makeBop(RICK_ASTLEY) }
        assertEquals(PasteOutcome.Refused(Refusal(code = "noConnection", canRetry = true)), paste)
    }

    @Test
    fun aPasteGoesToTheWorkerAsItCameFromTheAndroidBoppinApp() {
        val shared =
            "  Never Gonna Give You Up by Rick Astley\nhttps://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc  "
        val request = Answers.serving(Answers.response("bop/answers/saved/v1/bops/new-song.json")) { api, server ->
            api.makeBop(shared)
            assertEquals(1, server.requestCount)
            server.takeRequest()
        }
        assertEquals("POST", request.method)
        assertEquals("/api/v1/bops", request.url.encodedPath)
        assertEquals("boppin-android", request.headers["User-Agent"])
        assertTrue(request.headers["Content-Type"].orEmpty().startsWith("application/json"))
        val sent = Json.parseToJsonElement(checkNotNull(request.body).utf8()).jsonObject
        assertEquals(setOf("text"), sent.keys)
        assertEquals(shared, sent.getValue("text").jsonPrimitive.content)
    }

    @Test
    fun aBopsAnswerIsReadWholeOrNotAtAllAsTheRuleCasesSay() {
        val cases = RuleCases.android("bop/cases/reading-a-bop.json")
        assertTrue(cases.size >= 39)
        for (case in cases) {
            val has = RuleCases.has(case)
            when (val outcome = pasteOutcome(RuleCases.answer(case))) {
                is PasteOutcome.Made -> {
                    assertEquals(has, case.getValue("then").jsonPrimitive.content, "the bop")
                    assertEquals(
                        has,
                        case.getValue("reads").jsonArray.map { it.jsonPrimitive.content },
                        outcome.bop.musicApps.map { it.id }
                    )
                    assertEquals(has, case.getValue("album").jsonPrimitive.contentOrNull, outcome.bop.album)
                    assertEquals(has, case.getValue("cover").jsonPrimitive.contentOrNull, outcome.bop.cover)
                }

                is PasteOutcome.Refused -> assertEquals(has, RuleCases.refusalInItsPlace(case), outcome.refusal)
            }
        }
    }

    @Test
    fun aRefusalIsReadWholeOrNotAtAllAsTheRuleCasesSay() {
        val cases = RuleCases.android("paste/cases/reading-a-refusal.json")
        assertTrue(cases.size >= 21)
        for (case in cases) {
            val refusal = (case.getValue("reads") as? JsonObject)?.let(::refusal) ?: RuleCases.refusalInItsPlace(case)
            assertEquals(RuleCases.has(case), PasteOutcome.Refused(refusal), pasteOutcome(RuleCases.answer(case)))
        }
    }

    @Test
    fun nonHttpsLinksAndCoverAreDroppedFromABopsAnswer() {
        val body =
            """
            {
              "bop": {
                "id": "Ab3dE9xZ",
                "shortLink": "https://boppin.de/s/Ab3dE9xZ",
                "title": "Never Gonna Give You Up",
                "artist": "Rick Astley",
                "cover": "file:///etc/passwd",
                "shown": 5,
                "musicApps": [
                  {"id": "spotify", "name": "Spotify", "url": "$RICK_ASTLEY", "real": true},
                  {"id": "deezer", "name": "Deezer", "url": "tel:12345", "real": true},
                  {"id": "tidal", "name": "Tidal", "url": "http://tidal.com/track/1", "real": true},
                  {"id": "apple", "name": "Apple Music", "url": "javascript:alert(1)", "real": true},
                  {"id": "youtube", "name": "YouTube Music", "url": "content://de.boppin.covers/a.jpg", "real": true},
                  {"id": "qobuz", "name": "Qobuz", "url": "intent:#Intent;scheme=https;end", "real": true},
                  {"id": "amazon", "name": "Amazon Music", "url": "https://", "real": true}
                ]
              },
              "looking": false
            }
            """.trimIndent()
        val outcome = pasteOutcome(body) as PasteOutcome.Made
        assertNull(outcome.bop.cover)
        assertEquals(listOf(MusicAppLink("spotify", "Spotify", RICK_ASTLEY, real = true)), outcome.bop.musicApps)
    }

    @Test
    fun aBopWithANonHttpsShortLinkIsRefusedAsNotBoppinsAnswer() {
        val body =
            """
            {
              "bop": {
                "id": "Ab3dE9xZ",
                "shortLink": "javascript:alert(1)",
                "title": "Never Gonna Give You Up",
                "artist": "Rick Astley",
                "shown": 5,
                "musicApps": []
              },
              "looking": false
            }
            """.trimIndent()
        assertEquals(PasteOutcome.Refused(Refusal.notBoppinsAnswer), pasteOutcome(body))
    }
}

private fun refusal(reads: JsonObject): Refusal = Refusal(
    code = reads.getValue("code").jsonPrimitive.content,
    values = reads.getValue("values").jsonObject.mapValues { it.value.jsonPrimitive.content },
    canRetry = reads.getValue("canRetry").jsonPrimitive.boolean,
    pasteInstead = (reads.getValue("pasteInstead") as? JsonObject)?.let { hint ->
        Refusal.PasteInstead(
            kind = hint.getValue("kind").jsonPrimitive.content,
            musicApps = hint.getValue("musicApps").jsonArray.map { it.jsonObject }.map {
                Refusal.SourceMusicApp(
                    it.getValue("id").jsonPrimitive.content,
                    it.getValue("name").jsonPrimitive.content
                )
            }
        )
    }
)

private fun code(ofFile: String): String = ofFile.substringAfterLast('/').removeSuffix(".json").split('-')
    .mapIndexed { index, word -> if (index == 0) word else word.replaceFirstChar(Char::uppercaseChar) }
    .joinToString("")
