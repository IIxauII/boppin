package de.boppin

import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.currentTime
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.double
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import mockwebserver3.MockResponse
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds

private const val LIVE = "bop/answers/saved/v1/bops/live"
private const val NEW_SONG = "bop/answers/saved/v1/bops/new-song.json"

private fun saved(name: String): String = Answers.message("$LIVE/$name.json")

/** A bop whose `musicApp` shows what a rule case says, beside Spotify's real link. */
private fun bop(musicApp: String, shows: String): Bop {
    val spotify = MusicAppLink("spotify", "Spotify", "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC", real = true)
    val shown =
        when (shows) {
            "search link" -> listOf(MusicAppLink(musicApp, musicApp, "https://example.com/search?q=rick", real = false))
            "real link" -> listOf(MusicAppLink(musicApp, musicApp, "https://example.com/track/1", real = true))
            else -> emptyList()
        }
    return Bop("Ab3dE9xZ", "https://boppin.de/s/Ab3dE9xZ", "Never Gonna Give You Up", "Rick Astley", null, null, 5, listOf(spotify) + shown)
}

private fun JsonObject.time(key: String): Duration? = getValue(key).takeUnless { it is JsonNull }?.jsonPrimitive?.double?.seconds

/** A socket that sends each message at its time since it opened, then closes, fails or holds open, and records whether it was closed. */
private class FakeSocket(
    private val sends: List<Pair<Duration, String>>,
    private val holdsOpen: Boolean = false,
    private val fails: Boolean = false,
) {
    var closed = false

    val messages: Flow<String> =
        flow {
            try {
                var sent = Duration.ZERO
                for ((at, text) in sends) {
                    delay(at - sent)
                    sent = at
                    emit(text)
                }
                if (fails) throw IOException("dropped")
                if (holdsOpen) awaitCancellation()
            } finally {
                closed = true
            }
        }
}

/** Every bop the page shows while it listens on `socket`, on the test's own clock. */
private suspend fun TestScope.shown(before: Bop, socket: FakeSocket): List<Bop> = liveBop(before, socket.messages, testScheduler.timeSource).toList()

class LiveLinksTest {
    /** Each case on the page's own clock: the socket sends what the case says, then holds open. */
    @Test
    fun liveLinksFillTheBopPageAsTheRuleCasesSay() =
        runTest {
            val cases = Answers.file("bop/cases/live-links.json").getValue("cases").jsonArray.map { it.jsonObject }
            assertTrue(cases.size >= 10)
            for (rule in cases) {
                val musicApp = rule.getValue("musicApp").jsonPrimitive.content
                val url = rule.getValue("url").jsonPrimitive.content
                val before = bop(musicApp, rule.getValue("shows").jsonPrimitive.content)
                val sends = mutableListOf<Pair<Duration, String>>()
                rule.time("sentAtS")?.let { sends += it to """{"type":"link","links":[{"id":"$musicApp","url":"$url"}]}""" }
                rule.time("doneAtS")?.let { sends += it to """{"type":"done"}""" }
                val socket = FakeSocket(sends.sortedBy { it.first }, holdsOpen = true)
                val started = currentTime
                val shown = shown(before, socket).lastOrNull() ?: before
                val name = rule.toString()
                assertEquals(name, rule.time("stopsListeningAtS"), (currentTime - started).milliseconds)
                assertTrue(name, socket.closed)
                when (rule.getValue("then").jsonPrimitive.content) {
                    "real link" -> assertEquals(name, MusicAppLink(musicApp, musicApp, url, real = true), shown.musicApps.first { it.id == musicApp })
                    else -> assertEquals(name, before, shown)
                }
            }
        }

    @Test
    fun everySavedLiveMessageIsRead() {
        val files = Answers.files(LIVE).filterNot { it.endsWith("/no-such-bop.json") }
        assertEquals(3, files.size)
        for (file in files) assertTrue(file, LiveMessage.read(Answers.message(file)) != null)
        assertEquals(LiveMessage.Done, LiveMessage.read(saved("done")))
        assertEquals(
            LiveMessage.Links(listOf(LiveLink("youtube", "https://music.youtube.com/watch?v=Om61naQC8is"), LiveLink("tidal", "https://tidal.com/track/490851477"))),
            LiveMessage.read(saved("link")),
        )
        assertEquals(listOf("apple", "deezer", "spotify"), (LiveMessage.read(saved("snapshot")) as LiveMessage.Links).links.map { it.id })
    }

    @Test
    fun aMessageNoBoppinAppKnowsIsPassedBy() {
        for (text in listOf("""{"type":"aTypeNoBoppinAppKnows","links":[]}""", """{"links":[{"id":"tidal","url":"https://tidal.com/track/1"}]}""", """{"type":"link"}""", "not JSON")) {
            assertNull(text, LiveMessage.read(text))
        }
    }

    @Test
    fun aLinkThatIsntReadableIsDroppedAndTheRestKept() {
        val text = """{"type":"link","links":[{"id":7,"url":"https://tidal.com/track/1"},{"id":"tidal","url":"https://tidal.com/track/2"},{"id":"youtube"}]}"""
        assertEquals(LiveMessage.Links(listOf(LiveLink("tidal", "https://tidal.com/track/2"))), LiveMessage.read(text))
    }

    @Test
    fun eachRealLinkReplacesItsSearchLinkAsItIsFoundUntilDone() =
        runTest {
            val before = Answers.bop(NEW_SONG)
            val socket = FakeSocket(listOf(1.seconds to saved("snapshot"), 3.seconds to saved("link"), 4.seconds to saved("done")))
            val shown = shown(before, socket)
            assertEquals(2, shown.size)
            val real = shown.last().musicApps.filter { it.real }.associate { it.id to it.url }
            assertEquals(
                mapOf(
                    "spotify" to "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
                    "youtube" to "https://music.youtube.com/watch?v=Om61naQC8is",
                    "apple" to "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421",
                    "deezer" to "https://www.deezer.com/track/14408104",
                    "tidal" to "https://tidal.com/track/490851477",
                ),
                real,
            )
            assertEquals(before.musicApps.map { it.id to it.name }, shown.last().musicApps.map { it.id to it.name })
            assertEquals(setOf("apple", "deezer"), shown.first().musicApps.filter { it.real && it.id != "spotify" }.map { it.id }.toSet())
            assertTrue(socket.closed)
        }

    @Test
    fun listeningStopsAtDoneThoughTheSocketStaysOpen() =
        runTest {
            val before = Answers.bop(NEW_SONG)
            val socket = FakeSocket(listOf(1.seconds to saved("done"), 2.seconds to saved("link")), holdsOpen = true)
            assertEquals(emptyList<Bop>(), shown(before, socket))
            assertEquals(1_000L, currentTime)
            assertTrue(socket.closed)
        }

    @Test
    fun listeningStopsAfter35sThoughTheSocketStaysOpen() =
        runTest {
            val before = Answers.bop(NEW_SONG)
            val socket = FakeSocket(listOf(34_900.milliseconds to saved("link")), holdsOpen = true)
            val shown = shown(before, socket)
            assertEquals(1, shown.size)
            assertEquals(35_000L, currentTime)
            assertTrue(socket.closed)
        }

    @Test
    fun aLinkSentAt35sChangesNothing() =
        runTest {
            val socket = FakeSocket(listOf(35.seconds to saved("link")))
            assertEquals(emptyList<Bop>(), shown(Answers.bop(NEW_SONG), socket))
            assertTrue(socket.closed)
        }

    @Test
    fun aSocketThatFailsChangesNothing() =
        runTest {
            assertEquals(emptyList<Bop>(), shown(Answers.bop(NEW_SONG), FakeSocket(emptyList(), fails = true)))
        }

    @Test
    fun theSocketAsksForTheBopsLiveLinksFromTheAndroidBoppinAppAndReadsEachMessage() {
        val sent = listOf(saved("snapshot"), saved("link"), saved("done"))
        val upgrade =
            MockResponse.Builder()
                .webSocketUpgrade(
                    object : WebSocketListener() {
                        override fun onOpen(webSocket: WebSocket, response: Response) {
                            for (message in sent) webSocket.send(message)
                            webSocket.close(1000, null)
                        }
                    },
                ).build()
        val (received, request) =
            Answers.serving(upgrade) { api, server ->
                withTimeout(10.seconds) { api.liveLinks("Ab3dE9xZ").toList() } to server.takeRequest()
            }
        assertEquals(sent, received)
        assertEquals("/api/v1/bops/Ab3dE9xZ/live", request.url.encodedPath)
        assertEquals("boppin-android", request.headers["User-Agent"])
        assertEquals("websocket", request.headers["Upgrade"])
    }

    @Test
    fun aSocketToABopThatDoesntExistFailsAndChangesNothing() {
        val file = Answers.file("$LIVE/no-such-bop.json")
        assertEquals("noSuchBop", file.getValue("body").jsonObject.getValue("refusal").jsonObject.getValue("code").jsonPrimitive.content)
        val before = Answers.bop(NEW_SONG)
        val shown =
            Answers.serving(Answers.response("$LIVE/no-such-bop.json")) { api, _ ->
                withTimeout(10.seconds) { liveBop(before, api.liveLinks(before.id)).toList() }
            }
        assertEquals(emptyList<Bop>(), shown)
    }
}
