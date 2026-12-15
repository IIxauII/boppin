package de.boppin

import android.content.pm.ApplicationInfo
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import mockwebserver3.MockWebServer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

private val deezer = MusicApp("deezer", "Deezer")
private val tidal = MusicApp("tidal", "Tidal")

/** Robolectric gives each test a new app, so each starts as a new install. */
@RunWith(RobolectricTestRunner::class)
class SavedMusicAppTest {
    private val app = RuntimeEnvironment.getApplication()

    /** As the boppin app opens it on each start: a new object over what the device keeps. */
    private fun started() = SavedMusicApp(app)

    @Test
    fun aNewInstallHasNoSavedMusicApp() {
        assertNull(started().musicApp.value)
    }

    @Test
    fun theSavedMusicAppIsTheMusicAppSaved() {
        val saved = started()
        saved.save(deezer)
        assertEquals(deezer, saved.musicApp.value)
    }

    @Test
    fun theSavedMusicAppSurvivesARestart() {
        started().save(deezer)
        assertEquals(deezer, started().musicApp.value)
    }

    @Test
    fun theSavedMusicAppCanBeChanged() {
        val saved = started()
        saved.save(deezer)
        saved.save(tidal)
        assertEquals(tidal, saved.musicApp.value)
        assertEquals(tidal, started().musicApp.value)
    }

    @Test
    fun aClearedSavedMusicAppStaysClearedAfterARestart() {
        val saved = started()
        saved.save(deezer)
        saved.clear()
        assertNull(saved.musicApp.value)
        assertNull(started().musicApp.value)
    }

    /** Android's own backup may keep the Saved music app and what the first open asked, and carry them to a new phone. */
    @Test
    fun theBoppinAppMayBeBackedUp() {
        assertNotEquals(0, app.applicationInfo.flags and ApplicationInfo.FLAG_ALLOW_BACKUP)
    }

    @Test
    fun theSavedMusicAppCountsOnlyWhileTheWorkersListHoldsItAsTheRuleCasesSay() {
        val cases = RuleCases.android("catalog/cases/saved-music-app-listed.json")
        assertTrue(cases.size >= 7)
        for (case in cases) {
            val saved = case.getValue("savedMusicApp").jsonPrimitive.contentOrNull?.let { MusicApp(it, it) }
            val listed = (case.getValue("list") as? JsonArray)?.let { ids -> MusicApps(5, ids.map { MusicApp(it.jsonPrimitive.content, it.jsonPrimitive.content) }) }
            assertEquals(case.toString(), case.getValue("counts").jsonPrimitive.contentOrNull, SavedMusicApp.counts(saved, listed)?.id)
        }
    }

    /** One the list no longer holds stays stored, so it counts again once the list holds it again. */
    @Test
    fun aSavedMusicAppTheListNoLongerHoldsStaysStored() {
        started().save(deezer)
        assertNull(SavedMusicApp.counts(started().musicApp.value, MusicApps(5, listOf(tidal))))
        assertEquals(deezer, started().musicApp.value)
    }

    /** Whatever the requests to the Worker carry, the Saved music app is not in them. */
    @Test
    fun theSavedMusicAppIsNeverSentToTheWorker() {
        // Named by no saved answer and no pasted link below, so finding it in a request can only be the Saved music app.
        started().save(MusicApp("audiomack", "Audiomack"))
        val server = MockWebServer()
        server.start()
        try {
            server.enqueue(Answers.response("bop/answers/saved/v1/bops/new-song.json"))
            server.enqueue(Answers.response("catalog/answers/saved/v1/music-apps/DE.json"))
            val api = BoppinApi(server.url("/").toString())
            runBlocking {
                api.makeBop("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")
                api.musicApps()
            }
            assertEquals(2, server.requestCount)
            repeat(2) {
                val request = server.takeRequest()
                val everything = listOf(request.url.toString(), request.headers.toString(), request.body?.utf8().orEmpty()).joinToString("\n")
                assertFalse("${request.method} ${request.url.encodedPath}", everything.lowercase().contains("audiomack"))
            }
        } finally {
            server.close()
        }
    }
}
