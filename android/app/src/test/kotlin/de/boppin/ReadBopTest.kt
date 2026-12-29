package de.boppin

import java.io.IOException
import kotlinx.coroutines.runBlocking
import mockwebserver3.MockResponse
import okhttp3.OkHttpClient
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ReadBopTest {
    private fun read(path: String, id: String = "Ab3dE9xZ"): Pair<PasteOutcome, String> =
        Answers.serving(Answers.response(path)) { api, server ->
            val outcome = api.readBop(id)
            val request = server.takeRequest()
            outcome to "${request.method} ${request.url.encodedPath}"
        }

    @Test
    fun aKnownBopIsReadWithEverythingItsBopPageShows() {
        val (outcome, request) = read("bop/answers/saved/v1/bops/read/known-bop.json")
        assertEquals("GET /api/v1/bops/Ab3dE9xZ", request)
        val (bop, looking) = outcome as PasteOutcome.Made
        assertFalse(looking)
        assertEquals("Never Gonna Give You Up", bop.title)
        assertEquals("https://boppin.de/s/Ab3dE9xZ", bop.shortLink)
        assertEquals(
            MusicAppLink("deezer", "Deezer", "https://www.deezer.com/track/14408104", real = true),
            bop.musicApps.single { it.id == "deezer" }
        )
    }

    @Test
    fun aReadThatStartsARecheckIsLooking() {
        assertTrue((read("bop/answers/saved/v1/bops/read/starts-recheck.json").first as PasteOutcome.Made).looking)
    }

    @Test
    fun aMissingBopIsRefusedWithWhatToPasteInsteadAndNoTryAgain() {
        val (outcome, request) = read("bop/answers/saved/v1/bops/read/no-such-bop.json", id = "AAAAAAAA")
        assertEquals("GET /api/v1/bops/AAAAAAAA", request)
        val refusal = (outcome as PasteOutcome.Refused).refusal
        assertEquals("noSuchBop", refusal.code)
        assertFalse(refusal.canRetry)
        assertEquals("songLink", refusal.pasteInstead?.kind)
        assertEquals("Spotify", refusal.pasteInstead?.musicApps?.first()?.name)
    }

    @Test
    fun anIdIsAskedForAsOnePartOfTheAddress() {
        val request =
            Answers.serving(Answers.response("bop/answers/saved/v1/bops/read/no-such-bop.json")) { api, server ->
                api.readBop("abcd?x=1")
                server.takeRequest().url.encodedPath
            }
        assertEquals("/api/v1/bops/abcd%3Fx=1", request)
    }

    @Test
    fun noAnswerIsNoConnectionWhichCanBeTriedAgain() {
        val offline = OkHttpClient.Builder().addInterceptor { throw IOException("offline") }.build()
        val outcome = runBlocking { BoppinApi("https://boppin.de", offline).readBop("NoAnswer") }
        assertEquals(PasteOutcome.Refused(Refusal.noConnection), outcome)
    }

    @Test
    fun anOversizedAnswerIsRefusedAsNoConnection() {
        val oversized = "x".repeat(BoppinApi.MAX_ANSWER_BYTES.toInt() + 1)
        val responses = listOf(
            Answers.response(200, oversized),
            MockResponse.Builder()
                .code(200)
                .addHeader("Content-Type", "application/json")
                .chunkedBody(oversized, 65_536)
                .build()
        )
        for (response in responses) {
            val outcome = Answers.serving(response) { api, _ -> api.readBop("Ab3dE9xZ") }
            assertEquals(PasteOutcome.Refused(Refusal.noConnection), outcome)
        }
    }
}
