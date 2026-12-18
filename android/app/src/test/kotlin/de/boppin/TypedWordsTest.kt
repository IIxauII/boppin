package de.boppin

import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import mockwebserver3.Dispatcher
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.shadows.ShadowLog

private const val WORDS = "vangelis blade"

/** Typed words can name the person typing them, so they reach the Worker's body and nothing else. */
@RunWith(RobolectricTestRunner::class)
class TypedWordsTest {
    @Test
    fun typedWordsAreNeverLogged() {
        val server = MockWebServer()
        server.dispatcher =
            object : Dispatcher() {
                override fun dispatch(request: RecordedRequest): MockResponse = Answers.response(
                    if (request.url.encodedPath == "/api/v1/suggestions") {
                        "paste/answers/saved/v1/suggestions/vangelis-blade.json"
                    } else {
                        "bop/answers/saved/v1/bops/new-song.json"
                    }
                )
            }
        server.start()
        try {
            runBlocking {
                val api = BoppinApi(server.url("/").toString())
                val box =
                    PasteBox(
                        this,
                        makeBop = api::makeBop,
                        liveBop = { _, _ -> emptyFlow() },
                        suggest = api::suggestions
                    )
                var text = ""
                for (letter in WORDS) {
                    text += letter
                    box.changed(text)
                }
                val songs =
                    withTimeout(10.seconds) { box.panel.first { it is PasteBox.Panel.Songs } } as PasteBox.Panel.Songs
                box.pick(songs.songs.first().link)
                withTimeout(10.seconds) { box.state.first { it is PasteBox.State.Made } }
            }
        } finally {
            server.close()
        }
        val logged =
            ShadowLog.getLogs().filter { WORDS in it.msg.orEmpty() || WORDS in it.throwable?.toString().orEmpty() }
        assertEquals(emptyList<ShadowLog.LogItem>(), logged)
    }
}
