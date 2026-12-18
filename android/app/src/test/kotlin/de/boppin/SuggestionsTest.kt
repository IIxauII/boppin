package de.boppin

import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import okhttp3.OkHttpClient
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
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
        val brokenSong = Answers.response(200, """{"kind":"words","songs":[{"title":"Blinding Lights"}]}""")
        assertEquals(
            SuggestionsOutcome.Refused(Refusal.notBoppinsAnswer),
            Answers.serving(brokenSong) { api, _ -> api.suggestions("blinding lights") }
        )
    }

    @Test
    fun aKindANewerWorkerAddsShowsItsSongs() {
        val answer = Answers.response(200, """{"kind":"lyrics","songs":[]}""")
        assertEquals(
            SuggestionsOutcome.Songs(emptyList()),
            Answers.serving(answer) { api, _ -> api.suggestions("never gonna") }
        )
    }

    @Test
    fun noAnswerAtAllIsNoConnection() {
        val offline = OkHttpClient.Builder().addInterceptor { throw IOException("offline") }.build()
        val outcome = runBlocking { BoppinApi("https://boppin.de", offline).suggestions("blinding lights") }
        assertEquals(SuggestionsOutcome.Refused(Refusal.noConnection), outcome)
    }

    /** The words go in the body, never the address, which reaches the Worker's logs. */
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
