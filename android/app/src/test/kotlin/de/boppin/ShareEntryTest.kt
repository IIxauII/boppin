package de.boppin

import android.content.ComponentName
import android.content.Intent
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.shadows.ShadowLog
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds

/**
 * The Share entry's wait runs on the paste's clock (`Wait`), but `../libs/paste/cases/the-wait.json` pins no share:
 * its steps are typed in here until a case does.
 */
@RunWith(RobolectricTestRunner::class)
class ShareEntryTest {
    private val ownEntry = ComponentName(RuntimeEnvironment.getApplication(), ShareEntryActivity::class.java)

    /** What a music app hands over: a line of its own with the song's link in it. */
    private val shared = "Never Gonna Give You Up by Rick Astley https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=a1b2c3"

    /** The Share entry's end, through the boppin app's own OkHttp reading the Worker's answer. */
    private fun share(answer: String = "bop/answers/saved/v1/bops/new-song.json"): ShareEntry.State =
        Answers.serving(Answers.response(answer)) { api, _ -> sharedWith(api) }

    private suspend fun sharedWith(api: BoppinApi): ShareEntry.State {
        val scope = CoroutineScope(Dispatchers.Unconfined)
        try {
            val entry = ShareEntry(scope, api::makeBop, ownEntry)
            entry.share(shared)
            return entry.state.first { it !is ShareEntry.State.Waiting }
        } finally {
            scope.cancel()
        }
    }

    /** Each share's answer, given when the test says so. */
    private val answers = mutableListOf<CompletableDeferred<PasteOutcome>>()
    private val sent = mutableListOf<String>()

    private fun TestScope.entry(): ShareEntry =
        ShareEntry(
            this,
            makeBop = { text ->
                sent += text
                CompletableDeferred<PasteOutcome>().also { answers += it }.await()
            },
            ownEntry = ownEntry,
        )

    private fun TestScope.after(by: Duration) {
        advanceTimeBy(by)
        runCurrent()
    }

    @Test
    fun sendsTheSharedTextAsItCameAndHandsOverTheShortLinkAlone() {
        val (state, request) =
            Answers.serving(Answers.response("bop/answers/saved/v1/bops/new-song.json")) { api, server ->
                sharedWith(api) to server.takeRequest()
            }

        assertEquals("POST", request.method)
        assertEquals("/api/v1/bops", request.url.encodedPath)
        assertEquals(null, request.url.query)
        val body = Json.parseToJsonElement(checkNotNull(request.body).utf8()).jsonObject
        assertEquals(setOf("text"), body.keys)
        assertEquals(shared, body.getValue("text").jsonPrimitive.content)
        assertFalse(request.url.toString().contains("made"))

        val chooser = (state as? ShareEntry.State.HandOver ?: error("not handed over: $state")).secondShareSheet
        assertEquals(Intent.ACTION_CHOOSER, chooser.action)
        @Suppress("DEPRECATION")
        val send = checkNotNull(chooser.getParcelableExtra<Intent>(Intent.EXTRA_INTENT))
        assertEquals(Intent.ACTION_SEND, send.action)
        assertEquals("text/plain", send.type)
        assertEquals(setOf(Intent.EXTRA_TEXT, Intent.EXTRA_TITLE), send.extras?.keySet())
        assertEquals("https://boppin.de/s/Ab3dE9xZ", send.getStringExtra(Intent.EXTRA_TEXT))
        assertFalse(send.getStringExtra(Intent.EXTRA_TEXT)!!.contains("made"))
    }

    @Test
    fun leavesBoppinOutOfTheSecondShareSheet() {
        val chooser = (share() as ShareEntry.State.HandOver).secondShareSheet
        @Suppress("DEPRECATION")
        val excluded = checkNotNull(chooser.getParcelableArrayExtra(Intent.EXTRA_EXCLUDE_COMPONENTS))
        assertArrayEquals(arrayOf(ownEntry), excluded)
    }

    @Test
    fun aRefusedShareHandsNothingOver() {
        val state = share("paste/answers/saved/v1/bops/not-a-song.json")
        assertEquals("notASong", (state as? ShareEntry.State.Refused ?: error("not refused: $state")).refusal.code)
    }

    @Test
    fun anAnswerThatIsNotBoppinsJsonIsAMusicAppNotAnsweringThatCanBeTriedAgain() {
        val challenge = Answers.response(403, "<!DOCTYPE html><title>Just a moment...</title>", contentType = "text/html")
        val state = Answers.serving(challenge) { api, _ -> sharedWith(api) }
        assertEquals(ShareEntry.State.Refused(Refusal(code = "musicAppNotAnswering", canRetry = true)), state)
    }

    @Test
    fun neverLogsTheSharedText() {
        ShadowLog.clear()
        share()
        assertTrue(ShadowLog.getLogs().none { it.msg.contains("open.spotify.com") || it.msg.contains("Rick Astley") })
    }

    @Test
    fun withoutTextTheShareEntryEndsAtOnce() {
        val activity = Robolectric.buildActivity(ShareEntryActivity::class.java, Intent(Intent.ACTION_SEND).setType("text/plain")).setup().get()
        assertTrue(activity.isFinishing)
    }

    @Test
    fun theWaitStartsTellingAScreenReaderBopping() =
        runTest {
            val entry = entry()
            entry.share(shared)
            runCurrent()
            assertEquals(ShareEntry.State.Waiting(takingAWhile = false), entry.state.value)
            assertEquals(R.string.pasteBoxBopping, (entry.state.value as ShareEntry.State.Waiting).says)
            assertEquals(listOf(shared), sent)
        }

    @Test
    fun twoSecondsInItTellsAScreenReaderAMusicAppIsTakingAWhile() =
        runTest {
            val entry = entry()
            entry.share(shared)
            after(1.9.seconds)
            assertEquals(ShareEntry.State.Waiting(takingAWhile = false), entry.state.value)
            after(100.milliseconds)
            assertEquals(ShareEntry.State.Waiting(takingAWhile = true), entry.state.value)
            assertEquals(R.string.takingAWhile, (entry.state.value as ShareEntry.State.Waiting).says)
        }

    @Test
    fun fifteenSecondsInItGivesUpAsAMusicAppNotAnsweringWithTryAgain() =
        runTest {
            val entry = entry()
            entry.share(shared)
            after(14.9.seconds)
            assertEquals(ShareEntry.State.Waiting(takingAWhile = true), entry.state.value)
            after(100.milliseconds)
            assertEquals(ShareEntry.State.Refused(Refusal(code = "musicAppNotAnswering", canRetry = true)), entry.state.value)
            assertTrue(entry.canTryAgain)
        }

    @Test
    fun aBopAfterTheGiveUpIsDropped() =
        runTest {
            val entry = entry()
            entry.share(shared)
            after(15.seconds)
            answers.single().complete(Answers.paste("bop/answers/saved/v1/bops/new-song.json"))
            after(5.seconds)
            assertEquals(ShareEntry.State.Refused(Refusal(code = "musicAppNotAnswering", canRetry = true)), entry.state.value)
        }

    /** Every refusal the Worker saved for a paste: Try again only for a look that failed and a music app not answering. */
    @Test
    fun tryAgainIsOfferedOnlyWhereItCanHelp() =
        runTest {
            val refusals = Answers.files("paste/answers/saved/v1/bops").associateWith(Answers::paste).filterValues { it is PasteOutcome.Refused }
            assertTrue(refusals.size > 10)
            for ((file, outcome) in refusals) {
                val entry = entry()
                entry.share(shared)
                runCurrent()
                answers.last().complete(outcome)
                runCurrent()
                assertEquals(file, file.substringAfterLast('/') in listOf("look-failed.json", "music-app-not-answering.json"), entry.canTryAgain)
            }
        }

    @Test
    fun tryAgainWaitsAgainForWhatWasShared() =
        runTest {
            val entry = entry()
            entry.share(shared)
            after(1.seconds)
            answers.single().complete(Answers.paste("paste/answers/saved/v1/bops/look-failed.json"))
            runCurrent()
            entry.tryAgain()
            runCurrent()
            assertEquals(ShareEntry.State.Waiting(takingAWhile = false), entry.state.value)
            assertEquals(listOf(shared, shared), sent)
            answers.last().complete(Answers.paste("bop/answers/saved/v1/bops/new-song.json"))
            runCurrent()
            assertTrue(entry.state.value is ShareEntry.State.HandOver)
        }

    @Test
    fun aRefusalTryingAgainCanNotHelpIsNotSentAgain() =
        runTest {
            val entry = entry()
            entry.share(shared)
            runCurrent()
            answers.single().complete(Answers.paste("paste/answers/saved/v1/bops/not-a-source-music-app.json"))
            runCurrent()
            entry.tryAgain()
            runCurrent()
            assertFalse(entry.canTryAgain)
            assertEquals(listOf(shared), sent)
        }

    @Test
    fun theActivityMadeAgainSharesNothingTwice() =
        runTest {
            val entry = entry()
            entry.share(shared)
            entry.share(shared)
            runCurrent()
            assertEquals(listOf(shared), sent)
        }
}
