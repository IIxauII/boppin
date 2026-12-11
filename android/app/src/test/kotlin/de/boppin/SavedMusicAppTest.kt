package de.boppin

import android.content.pm.ApplicationInfo
import kotlinx.coroutines.runBlocking
import mockwebserver3.MockWebServer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.xmlpull.v1.XmlPullParser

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

    @Test
    fun theBoppinAppIsNeverBackedUp() {
        assertEquals(0, app.applicationInfo.flags and ApplicationInfo.FLAG_ALLOW_BACKUP)
    }

    /** Android 12 and up read these rules, not `allowBackup` alone, for a transfer to a new phone. */
    @Test
    fun noneOfTheBoppinAppsDataIsBackedUpOrMovedToANewPhone() {
        val parser = app.resources.getXml(R.xml.data_extraction_rules)
        val excluded = mutableMapOf<String, MutableSet<String>>()
        var section = ""
        while (parser.next() != XmlPullParser.END_DOCUMENT) {
            if (parser.eventType != XmlPullParser.START_TAG) continue
            when (parser.name) {
                "cloud-backup", "device-transfer" -> section = parser.name
                "exclude" -> if (parser.getAttributeValue(null, "path") == ".") excluded.getOrPut(section) { mutableSetOf() } += parser.getAttributeValue(null, "domain")
                "include" -> fail("$section includes ${parser.getAttributeValue(null, "domain")}")
            }
        }
        val every = setOf("root", "file", "database", "sharedpref", "external", "device_root", "device_file", "device_database", "device_sharedpref")
        assertEquals(mapOf("cloud-backup" to every, "device-transfer" to every), excluded)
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
