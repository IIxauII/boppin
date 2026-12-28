package de.boppin

import java.io.IOException
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeSource
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.firstOrNull
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.onCompletion
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestCoroutineScheduler
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.currentTime
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.boolean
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

private const val LIVE = "bop/answers/saved/v1/bops/live"
private const val NEW_SONG = "bop/answers/saved/v1/bops/new-song.json"

private fun saved(name: String): String = Answers.message("$LIVE/$name.json")

internal fun bop(musicApp: String, shows: String): Bop {
    val spotify =
        MusicAppLink("spotify", "Spotify", "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC", real = true)
    val shown =
        when (shows) {
            "search link" -> listOf(MusicAppLink(musicApp, musicApp, "https://example.com/search?q=rick", real = false))
            "real link" -> listOf(MusicAppLink(musicApp, musicApp, "https://example.com/track/1", real = true))
            else -> emptyList()
        }
    return Bop(
        "Ab3dE9xZ",
        "https://boppin.de/s/Ab3dE9xZ",
        "Never Gonna Give You Up",
        "Rick Astley",
        null,
        null,
        5,
        listOf(spotify) + shown
    )
}

internal fun JsonObject.time(key: String): Duration? =
    getValue(key).takeUnless { it is JsonNull }?.jsonPrimitive?.double?.seconds

internal val JsonObject.away: JsonObject? get() = getValue("away") as? JsonObject

internal suspend fun MutableStateFlow<Boolean>.leaveAndComeBack(away: JsonObject) {
    delay(away.time("leftAtS")!!)
    value = false
    delay(away.time("backAtS")!! - away.time("leftAtS")!!)
    value = true
}

private class FakeSocket(
    private val sends: List<Pair<Duration, String>>,
    private val holdsOpen: Boolean = false,
    private val fails: Boolean = false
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

private suspend fun TestScope.shown(before: Bop, socket: FakeSocket): List<Bop> =
    liveBop(before, { socket.messages }, testScheduler.timeSource.markNow()).toList()

private fun linkMessage(type: String, musicApp: String, url: String): String =
    """{"type":"$type","links":[{"id":"$musicApp","url":"$url"}]}"""

internal class FakeWorker(
    private val scheduler: TestCoroutineScheduler,
    private val type: String,
    private val musicApp: String,
    private val url: String,
    private val sentAt: Duration?,
    private val doneAt: Duration?,
    private val answeredAt: Duration? = null
) {
    val opened = mutableListOf<Duration>()

    fun socket(): Flow<String> = flow {
        opened += scheduler.currentTime.milliseconds
        if (opened.size > 1 && answeredAt != null) delay(answeredAt - opened.last())
        val now = scheduler.currentTime.milliseconds
        val known = type == "link" || type == "snapshot"
        emit(
            if (known && sentAt != null &&
                sentAt < now
            ) {
                linkMessage("snapshot", musicApp, url)
            } else {
                """{"type":"snapshot","links":[]}"""
            }
        )
        if (doneAt != null && doneAt < now) emit("""{"type":"done"}""")
        val later =
            listOfNotNull(
                sentAt?.takeIf { it >= now }?.let { it to linkMessage(type, musicApp, url) },
                doneAt?.takeIf { it >= now }?.let { it to """{"type":"done"}""" }
            ).sortedBy { it.first }
        for ((at, text) in later) {
            delay(at - scheduler.currentTime.milliseconds)
            emit(text)
        }
        awaitCancellation()
    }
}

class LiveLinksTest {
    @Test
    fun liveLinksFillTheBopPageAsTheRuleCasesSay() {
        val cases = RuleCases.android("bop/cases/live-links.json")
        assertTrue(cases.size >= 30)
        for (rule in cases) followsTheLiveLinksCase(rule)
    }

    private fun followsTheLiveLinksCase(rule: JsonObject) = runTest {
        val name = rule.toString()
        // This app closes the socket itself as the person leaves.
        rule.away?.let { assertEquals(name, it.time("leftAtS"), it.time("socketClosesAtS")) }
        val musicApp = rule.getValue("musicApp").jsonPrimitive.content
        val url = rule.getValue("url").jsonPrimitive.content
        val before = bop(musicApp, rule.getValue("shows").jsonPrimitive.content)
        val worker =
            FakeWorker(
                testScheduler,
                rule.getValue("type").jsonPrimitive.content,
                musicApp,
                url,
                rule.time("sentAtS"),
                rule.time("doneAtS"),
                rule.time("answeredAtS")
            )
        val inSight = MutableStateFlow(true)
        rule.away?.let { away -> launch { inSight.leaveAndComeBack(away) } }
        var stoppedAt: Duration? = null
        val box =
            PasteBox(
                this,
                makeBop = { PasteOutcome.Refused(Refusal.noConnection) },
                liveBop = { bop, askedAt ->
                    liveBop(bop, worker::socket, askedAt, inSight)
                        .onCompletion { stoppedAt = currentTime.milliseconds }
                },
                readBop = {
                    delay(rule.time("shownAtS")!!)
                    PasteOutcome.Made(before, looking = rule.getValue("looking").jsonPrimitive.boolean)
                },
                timeSource = testScheduler.timeSource
            )
        box.open(ClaimedLink("Ab3dE9xZ", neverAutoOpens = false), savedMusicApp = null)
        advanceUntilIdle()
        val shown = (box.state.value as PasteBox.State.Made).bop
        assertEquals(name, rule.time("stopsListeningAtS"), stoppedAt)
        assertEquals(name, rule.time("asksAtS"), worker.opened.drop(1).singleOrNull())
        when (rule.getValue("then").jsonPrimitive.content) {
            "real link" -> assertEquals(
                name,
                MusicAppLink(musicApp, musicApp, url, real = true),
                shown.musicApps.first { it.id == musicApp }
            )

            else -> assertEquals(name, before, shown)
        }
    }

    @Test
    fun everySavedLiveMessageIsRead() {
        val files = Answers.files(LIVE).filterNot { it.endsWith("/no-such-bop.json") }
        assertEquals(3, files.size)
        for (file in files) assertTrue(file, LiveMessage.read(Answers.message(file)) != null)
        assertEquals(LiveMessage.Done, LiveMessage.read(saved("done")))
        assertEquals(
            LiveMessage.Links(
                listOf(
                    LiveLink("youtube", "https://music.youtube.com/watch?v=Om61naQC8is"),
                    LiveLink("tidal", "https://tidal.com/track/490851477")
                )
            ),
            LiveMessage.read(saved("link"))
        )
        assertEquals(
            listOf("apple", "deezer", "spotify"),
            (LiveMessage.read(saved("snapshot")) as LiveMessage.Links).links.map { it.id }
        )
    }

    @Test
    fun aMessageThatIsntJsonIsPassedBy() {
        assertNull(LiveMessage.read("not JSON"))
    }

    @Test
    fun liveLinksRejectMalformedOrHostlessUrlsAndAcceptUppercaseHttps() {
        val links = LiveLinks(bop("deezer", "search link"))
        val bad = listOf(
            "https://",
            "https:///track/1",
            "http://www.deezer.com/track/14408104",
            "https://evil@www.deezer.com/track/14408104",
            "https://www.deezer.com:8443/track/14408104"
        )
        for (url in bad) {
            assertNull(url, LiveMessage.read(linkMessage("link", "deezer", url)))
            assertEquals(
                url,
                emptyList<MusicAppLink>(),
                links.receive(LiveMessage.Links(listOf(LiveLink("deezer", url))), 1.seconds)
            )
        }
        val upper = "HTTPS://www.deezer.com/track/14408104"
        assertEquals(
            listOf(MusicAppLink("deezer", "deezer", upper, real = true)),
            links.receive(LiveMessage.Links(listOf(LiveLink("deezer", upper))), 2.seconds)
        )
    }

    @Test
    fun aLiveLinksMessageIsReadWholeOrSkippedAsTheRuleCasesSay() {
        val cases = RuleCases.android("bop/cases/reading-a-live-links-message.json")
        assertTrue(cases.size >= 19)
        for (case in cases) readsTheLiveLinksMessagesOf(case)
    }

    private fun readsTheLiveLinksMessagesOf(case: JsonObject) = runTest {
        val has = RuleCases.has(case)
        var shown =
            bop("deezer", "search link").copy(
                musicApps = listOf("deezer", "tidal").map {
                    MusicAppLink(it, it, "https://example.com/search?q=rick", real = false)
                }
            )
        val messages = case.getValue("messages").jsonArray
        val socket = FakeSocket(messages.map { Duration.ZERO to it.toString() }, holdsOpen = true)
        val page =
            launch {
                liveBop(shown, { socket.messages }, testScheduler.timeSource.markNow()).collect { shown = it }
            }
        runCurrent()
        assertEquals(
            has,
            case.getValue("reads").jsonArray.map { it.jsonPrimitive.content },
            shown.musicApps.filter { it.real }.map { it.id }
        )
        assertEquals(has, case.getValue("listening").jsonPrimitive.boolean, page.isActive)
        assertEquals(has, page.isActive, !socket.closed)
        page.cancel()
    }

    @Test
    fun eachRealLinkReplacesItsSearchLinkAsItIsFoundUntilDone() = runTest {
        val before = Answers.bop(NEW_SONG)
        val socket =
            FakeSocket(
                listOf(1.seconds to saved("snapshot"), 3.seconds to saved("link"), 4.seconds to saved("done"))
            )
        val shown = shown(before, socket)
        assertEquals(2, shown.size)
        val real = shown.last().musicApps.filter { it.real }.associate { it.id to it.url }
        assertEquals(
            mapOf(
                "spotify" to "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
                "youtube" to "https://music.youtube.com/watch?v=Om61naQC8is",
                "apple" to "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421",
                "deezer" to "https://www.deezer.com/track/14408104",
                "tidal" to "https://tidal.com/track/490851477"
            ),
            real
        )
        assertEquals(before.musicApps.map { it.id to it.name }, shown.last().musicApps.map { it.id to it.name })
        assertEquals(
            setOf("apple", "deezer"),
            shown.first().musicApps.filter { it.real && it.id != "spotify" }.map { it.id }.toSet()
        )
        assertTrue(socket.closed)
    }

    @Test
    fun listeningStopsAtDoneThoughTheSocketStaysOpen() = runTest {
        val before = Answers.bop(NEW_SONG)
        val socket = FakeSocket(listOf(1.seconds to saved("done"), 2.seconds to saved("link")), holdsOpen = true)
        assertEquals(emptyList<Bop>(), shown(before, socket))
        assertEquals(1_000L, currentTime)
        assertTrue(socket.closed)
    }

    @Test
    fun listeningStopsAfter35sThoughTheSocketStaysOpen() = runTest {
        val before = Answers.bop(NEW_SONG)
        val socket = FakeSocket(listOf(34_900.milliseconds to saved("link")), holdsOpen = true)
        val shown = shown(before, socket)
        assertEquals(1, shown.size)
        assertEquals(35_000L, currentTime)
        assertTrue(socket.closed)
    }

    @Test
    fun aLinkSentAt35sChangesNothing() = runTest {
        val socket = FakeSocket(listOf(35.seconds to saved("link")))
        assertEquals(emptyList<Bop>(), shown(Answers.bop(NEW_SONG), socket))
        assertTrue(socket.closed)
    }

    @Test
    fun aSocketThatFailsChangesNothing() = runTest {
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
                    }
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
    fun liveLinksEscapesTheBopIdAsOnePathSegment() {
        for ((id, expectedPath) in listOf(
            "abcd?x=1" to "/api/v1/bops/abcd%3Fx=1/live",
            "a/b" to "/api/v1/bops/a%2Fb/live"
        )) {
            val request =
                Answers.serving(Answers.response("$LIVE/no-such-bop.json")) { api, server ->
                    runCatching { withTimeoutOrNull(2.seconds) { api.liveLinks(id).firstOrNull() } }
                    server.takeRequest()
                }
            assertEquals(id, expectedPath, request.url.encodedPath)
        }
    }

    @Test
    fun aSocketToABopThatDoesntExistFailsAndChangesNothing() {
        val file = Answers.file("$LIVE/no-such-bop.json")
        assertEquals(
            "noSuchBop",
            file.getValue("body").jsonObject.getValue("refusal").jsonObject.getValue("code").jsonPrimitive.content
        )
        val before = Answers.bop(NEW_SONG)
        val shown =
            Answers.serving(Answers.response("$LIVE/no-such-bop.json")) { api, _ ->
                withTimeoutOrNull(2.seconds) {
                    liveBop(before, { api.liveLinks(before.id) }, TimeSource.Monotonic.markNow()).firstOrNull()
                }
            }
        assertNull(shown)
    }
}
