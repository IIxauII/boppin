package de.boppin

import java.io.IOException
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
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
            // The store listing's song is the one other song among them.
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
    fun fieldsANewerWorkerAddsArePassedBy() {
        val bop = Answers.bop("bop/answers/by-hand/v1/bops/unknown-field.json")
        assertEquals("Never Gonna Give You Up", bop.title)
        assertNull(bop.album)
        assertNull(bop.cover)
        assertEquals(listOf("spotify", "deezer"), bop.musicApps.map { it.id })
    }

    @Test
    fun everySavedRefusalIsReadByItsCodeAndOffersTryAgainOnlyWhereItCanHelp() {
        val files = Answers.files("paste/answers/saved/v1/bops")
        assertEquals(15, files.size)
        val retried = mutableListOf<String>()
        for (file in files) {
            val refusal = Answers.refusal(file)
            assertEquals(file, code(ofFile = file), refusal.code)
            if (refusal.canRetry) retried += refusal.code
        }
        assertEquals(listOf("lookFailed", "musicAppNotAnswering"), retried.sorted())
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
    fun aCodeNoBoppinAppKnowsIsKeptAsItComesWithItsTryAgain() {
        val refusal = Answers.refusal("paste/answers/by-hand/v1/unknown-code.json")
        assertEquals(
            Refusal(code = "aCodeNoAppKnows", values = mapOf("musicApp" to "Spotify"), canRetry = true),
            refusal
        )
    }

    @Test
    fun aValueThatIsntTextIsDroppedAndTheRefusalKept() {
        val body =
            """{"refusal":{"code":"isrcNotFound","values":{"isrc":7,"musicApp":"Spotify"},""" +
                """"canRetry":false,"pasteInstead":null}}"""
        val paste = Answers.serving(Answers.response(404, body)) { api, _ -> api.makeBop("USXXX2600001") }
        assertEquals(
            PasteOutcome.Refused(
                Refusal(code = "isrcNotFound", values = mapOf("musicApp" to "Spotify"), canRetry = false)
            ),
            paste
        )
    }

    // The stand-in holds it 20 s for a Screens run; read here, it is the new song.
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

    /** Each case is the saved new song's answer with its bop's music apps and cover replaced by the case's. */
    @Test
    fun oneUnreadableLinkOrCoverCostsThatAloneAsTheRuleCasesSay() {
        val saved = Answers.file("bop/answers/saved/v1/bops/new-song.json").getValue("body").jsonObject
        val cases = RuleCases.android("bop/cases/reading-a-bop.json")
        assertTrue(cases.size >= 15)
        for (case in cases) {
            val bop =
                JsonObject(
                    saved.getValue("bop").jsonObject +
                        mapOf("musicApps" to case.getValue("musicApps"), "cover" to case.getValue("cover"))
                )
            val outcome = pasteOutcome(JsonObject(saved + ("bop" to bop)).toString())
            val name = case.toString()
            when (val then = case.getValue("then").jsonPrimitive.content) {
                "the bop" -> {
                    val made = (outcome as? PasteOutcome.Made ?: error("$name: $outcome")).bop
                    assertEquals(
                        name,
                        case.getValue("reads").jsonArray.map { it.jsonPrimitive.content },
                        made.musicApps.map { it.id }
                    )
                    assertEquals(name, case.getValue("coverRead").jsonPrimitive.contentOrNull, made.cover)
                }

                else -> assertEquals(
                    name,
                    then,
                    (outcome as? PasteOutcome.Refused ?: error("$name: $outcome")).refusal.code
                )
            }
        }
    }
}

/** `not-a-source-music-app.json` is `notASourceMusicApp` (`../libs/paste/answers/README.md`). */
private fun code(ofFile: String): String = ofFile.substringAfterLast('/').removeSuffix(".json").split('-')
    .mapIndexed { index, word -> if (index == 0) word else word.replaceFirstChar(Char::uppercaseChar) }
    .joinToString("")
