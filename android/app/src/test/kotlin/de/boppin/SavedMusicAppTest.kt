package de.boppin

import android.content.Context
import android.content.pm.ApplicationInfo
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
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

    @Test
    fun theBoppinAppMayBeBackedUp() {
        assertNotEquals(0, app.applicationInfo.flags and ApplicationInfo.FLAG_ALLOW_BACKUP)
    }

    private fun SavedMusicApp.reads(list: MusicApps?) = MusicAppsList(CoroutineScope(Dispatchers.Unconfined), this) {
        list?.let(MusicAppsOutcome::Listed) ?: MusicAppsOutcome.Refused(Refusal.noConnection)
    }.load()

    @Test
    fun theSavedMusicAppCountsOnlyWhileTheWorkersListHoldsItAsTheRuleCasesSay() {
        val cases = RuleCases.android("catalog/cases/saved-music-app-listed.json")
        assertTrue(cases.size >= 13)
        for (case in cases) {
            fun list(field: String) = (case.getValue(field) as? JsonArray)?.let { ids ->
                MusicApps(5, ids.map { MusicApp(it.jsonPrimitive.content, it.jsonPrimitive.content) })
            }
            val counts = case.getValue("counts").jsonPrimitive.contentOrNull
            app.getSharedPreferences("saved-music-app", Context.MODE_PRIVATE).edit().clear().commit()
            val earlier = started()
            case.getValue("savedMusicApp").jsonPrimitive.contentOrNull?.let { earlier.save(MusicApp(it, it)) }
            list("remembered")?.let { earlier.reads(it) }

            val saved = started()
            if (list("list") == null) assertEquals("$case, before the read fails", counts, saved.musicApp.value?.id)
            saved.reads(list("list"))
            assertEquals(case.toString(), counts, saved.musicApp.value?.id)
            assertEquals("$case, at the next start", counts, started().musicApp.value?.id)
        }
    }

    @Test
    fun aSavedMusicAppTheListNoLongerHoldsStaysStored() {
        val saved = started()
        saved.save(deezer)
        saved.listed(MusicApps(5, listOf(tidal)))
        assertNull(saved.musicApp.value)
        val restarted = started()
        restarted.listed(MusicApps(5, listOf(tidal, deezer)))
        assertEquals(deezer, restarted.musicApp.value)
    }

    @Test
    fun aMusicAppSavedFromABopPageCountsThoughTheRememberedListIsOlder() {
        started().listed(MusicApps(5, listOf(deezer)))
        val saved = started()
        val firstOpen = FirstOpen(app, saved)
        firstOpen.opened(tidal)
        firstOpen.wentAway()
        firstOpen.cameBack()
        firstOpen.answer(yes = true)
        assertEquals(tidal, saved.musicApp.value)
        assertEquals(tidal, started().musicApp.value)
    }

    @Test
    fun theSavedMusicAppIsNeverSentToTheWorker() {
        // No saved answer or link below names it, so finding it in a request can only be the Saved music app.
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
                val everything =
                    listOf(request.url.toString(), request.headers.toString(), request.body?.utf8().orEmpty())
                        .joinToString("\n")
                assertFalse(
                    "${request.method} ${request.url.encodedPath}",
                    everything.lowercase().contains("audiomack")
                )
            }
        } finally {
            server.close()
        }
    }
}
