package de.boppin

import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.OkHttpClient
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private fun suggestions(file: String): SuggestionsOutcome = Answers.suggestions(file)

class SuggestionsTest {
    @Test
    fun wordsGetUpToFiveSongsWithWhatTheirRowsShowAndTheLinkAPickPastes() {
        val songs = (suggestions("words.json") as SuggestionsOutcome.Songs).songs
        assertEquals(
            Suggestion(
                link = "https://www.deezer.com/track/908604612",
                title = "Blinding Lights",
                artist = "The Weeknd",
                album = null,
                cover =
                    "https://cdn-images.dzcdn.net/images/cover/fd00ebd6d30d7253f813dba3bb1c66a9/" +
                        "250x250-000000-80-0-0.jpg"
            ),
            songs.first()
        )
        assertEquals(listOf("The Weeknd", "Emily Dawn", "Tebey", "Victoria Voss", "Loi"), songs.map { it.artist })
    }

    @Test
    fun wordsNoSongIsFoundForGetNone() {
        assertEquals(SuggestionsOutcome.Songs(emptyList()), suggestions("none-found.json"))
    }

    @Test
    fun textTheWorkerReadsAsALinkOrAnIsrcGetsItsRowInsteadOfSongs() {
        assertEquals(SuggestionsOutcome.Link, suggestions("link.json"))
        assertEquals(SuggestionsOutcome.Isrc, suggestions("isrc.json"))
    }

    @Test
    fun tooFewLettersAreRefusedWithHowManyASongSearchNeeds() {
        assertEquals(
            SuggestionsOutcome.Refused(
                Refusal(code = "songSearchShort", values = mapOf("letters" to "3"), canRetry = false)
            ),
            suggestions("too-few-letters.json")
        )
    }

    @Test
    fun theVisitorLimitAndASongSearchThatsDownAreRefusals() {
        assertEquals(
            SuggestionsOutcome.Refused(Refusal(code = "songSearchLimit", canRetry = true)),
            suggestions("visitor-limit.json")
        )
        assertEquals(
            SuggestionsOutcome.Refused(Refusal(code = "songSearchDown", canRetry = true)),
            suggestions("song-search-down.json")
        )
    }

    @Test
    fun anAnswerThatIsntBoppinsJsonIsAMusicAppNotAnswering() {
        val challenge = Answers.response(403, "<html>Just a moment...</html>", contentType = "text/html")
        assertEquals(
            SuggestionsOutcome.Refused(Refusal.notBoppinsAnswer),
            Answers.serving(challenge) { api, _ -> api.suggestions("blinding lights") }
        )
    }

    @Test
    fun aSongSearchsAnswerIsReadWholeOrNotAtAllAsTheRuleCasesSay() {
        val cases = RuleCases.android("paste/cases/reading-suggestions.json")
        assertTrue(cases.size >= 19)
        for (case in cases) {
            val expected =
                when (case.getValue("then").jsonPrimitive.content) {
                    "songs" -> SuggestionsOutcome.Songs(
                        case.getValue("reads").jsonArray.map { suggestion(it.jsonObject) }
                    )

                    "link" -> SuggestionsOutcome.Link

                    "isrc" -> SuggestionsOutcome.Isrc

                    else -> SuggestionsOutcome.Refused(RuleCases.refusalInItsPlace(case))
                }
            assertEquals(RuleCases.has(case), expected, suggestionsOutcome(RuleCases.answer(case)))
        }
    }

    private fun suggestion(reads: JsonObject): Suggestion = Suggestion(
        link = reads.getValue("link").jsonPrimitive.content,
        title = reads.getValue("title").jsonPrimitive.content,
        artist = reads.getValue("artist").jsonPrimitive.content,
        album = reads.getValue("album").jsonPrimitive.contentOrNull,
        cover = reads.getValue("cover").jsonPrimitive.contentOrNull
    )

    @Test
    fun noAnswerAtAllIsNoConnection() {
        val offline = OkHttpClient.Builder().addInterceptor { throw IOException("offline") }.build()
        val outcome = runBlocking { BoppinApi("https://boppin.de", offline).suggestions("blinding lights") }
        assertEquals(SuggestionsOutcome.Refused(Refusal.noConnection), outcome)
    }

    @Test
    fun theWordsGoToTheWorkerInTheBodyFromTheBoppinApp() {
        val request =
            Answers.serving(Answers.response("paste/answers/saved/v1/suggestions/words.json")) { api, server ->
                api.suggestions("blinding lights")
                server.takeRequest(5, TimeUnit.SECONDS)
            }!!
        assertEquals("POST", request.method)
        assertEquals("/api/v1/suggestions", request.url.encodedPath)
        assertNull(request.url.query)
        assertEquals("boppin-android", request.headers["User-Agent"])
        assertEquals(
            JsonObject(mapOf("text" to JsonPrimitive("blinding lights"))),
            Json.parseToJsonElement(request.body!!.utf8())
        )
    }
}
