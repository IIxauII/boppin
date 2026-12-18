package de.boppin

import android.content.ComponentName
import android.content.Intent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import kotlin.math.roundToInt
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.currentTime
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.double
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.shadows.ShadowLog

/** The Share entry's wait runs on the paste's clock (`Wait`), and follows `../libs/paste/cases/the-wait.json`'s share cases. */
@RunWith(RobolectricTestRunner::class)
class ShareEntryTest {
    @get:Rule
    val compose = createComposeRule()

    private val app = RuntimeEnvironment.getApplication()
    private val ownEntries =
        listOf(ComponentName(app, ShareEntryActivity::class.java), ComponentName(app, OPEN_IN_BOPPIN))

    /** What a music app hands over: a line of its own with the song's link in it. */
    private val shared =
        "Never Gonna Give You Up by Rick Astley https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=a1b2c3"

    /** The Share entry's end, through the boppin app's own OkHttp reading the Worker's answer. */
    private fun share(answer: String = "bop/answers/saved/v1/bops/new-song.json"): ShareEntry.State =
        Answers.serving(Answers.response(answer)) { api, _ -> sharedWith(api) }

    private suspend fun sharedWith(api: BoppinApi): ShareEntry.State {
        val scope = CoroutineScope(Dispatchers.Unconfined)
        try {
            val entry = ShareEntry(scope, api::makeBop, ownEntries)
            entry.share(shared)
            return entry.state.first {
                it !is ShareEntry.State.Waiting
            }.also { (it as? ShareEntry.State.HandOver)?.secondShareSheet?.await() }
        } finally {
            scope.cancel()
        }
    }

    /** Each share's answer, given when the test says so. */
    private val answers = mutableListOf<CompletableDeferred<PasteOutcome>>()
    private val sent = mutableListOf<String>()

    private fun TestScope.entry(): ShareEntry = ShareEntry(
        this,
        makeBop = { text ->
            sent += text
            CompletableDeferred<PasteOutcome>().also { answers += it }.await()
        },
        ownEntries = ownEntries,
        cover = {
            delay(SharedCover.WAIT)
            null
        }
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

        val chooser =
            runBlocking {
                (state as? ShareEntry.State.HandOver ?: error("not handed over: $state")).secondShareSheet.await()
            }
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
    fun leavesTheShareEntryAndOpenInBoppinOutOfTheSecondShareSheet() {
        val chooser = runBlocking { (share() as ShareEntry.State.HandOver).secondShareSheet.await() }

        @Suppress("DEPRECATION")
        val excluded = checkNotNull(chooser.getParcelableArrayExtra(Intent.EXTRA_EXCLUDE_COMPONENTS))
        assertEquals(ownEntries.toSet(), excluded.toSet())
    }

    @Test
    fun aRefusedShareHandsNothingOver() {
        val state = share("paste/answers/saved/v1/bops/not-a-song.json")
        assertEquals("notASong", (state as? ShareEntry.State.Refused ?: error("not refused: $state")).refusal.code)
    }

    @Test
    fun anAnswerThatIsNotBoppinsJsonIsAMusicAppNotAnsweringThatCanBeTriedAgain() {
        val challenge =
            Answers.response(403, "<!DOCTYPE html><title>Just a moment...</title>", contentType = "text/html")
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
        val activity =
            Robolectric
                .buildActivity(ShareEntryActivity::class.java, Intent(Intent.ACTION_SEND).setType("text/plain"))
                .setup()
                .get()
        assertTrue(activity.isFinishing)
    }

    @Test
    fun withTextLongerThanAPasteTheShareEntryEndsAtOnce() {
        val tooLong = shared + "x".repeat(PasteBoxRules.LONGEST_PASTE + 1 - shared.length)
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, tooLong)
        val activity = Robolectric.buildActivity(ShareEntryActivity::class.java, send).setup().get()
        assertTrue(activity.isFinishing)
    }

    /** The share cases of the longest text boppin takes: a share that is empty or too long ends without a card. */
    @Test
    fun aShareFollowsTheLongestPasteRuleCases() = runTest {
        val cases =
            RuleCases.android("paste/cases/longest-paste.json").filter {
                it.getValue("via").jsonPrimitive.content == "share"
            }
        assertTrue(cases.size >= 4)
        for (case in cases) {
            val text = RuleCases.padded(case)
            val then = case.getValue("then").jsonPrimitive.content
            assertEquals("${text.length} characters", then == "a wait", ShareEntry.takes(text))
            if (then != "a wait") continue
            sent.clear()
            val entry = entry()
            entry.share(text)
            runCurrent()
            assertEquals(ShareEntry.State.Waiting(takingAWhile = false), entry.state.value)
            assertEquals(listOf(text), sent)
        }
    }

    @Test
    fun theWaitStartsTellingAScreenReaderBopping() = runTest {
        val entry = entry()
        entry.share(shared)
        runCurrent()
        assertEquals(ShareEntry.State.Waiting(takingAWhile = false), entry.state.value)
        assertEquals(R.string.pasteBoxBopping, (entry.state.value as ShareEntry.State.Waiting).says)
        assertEquals(listOf(shared), sent)
    }

    @Test
    fun twoSecondsInItTellsAScreenReaderAMusicAppIsTakingAWhile() = runTest {
        val entry = entry()
        entry.share(shared)
        after(1.9.seconds)
        assertEquals(ShareEntry.State.Waiting(takingAWhile = false), entry.state.value)
        after(100.milliseconds)
        assertEquals(ShareEntry.State.Waiting(takingAWhile = true), entry.state.value)
        assertEquals(R.string.takingAWhile, (entry.state.value as ShareEntry.State.Waiting).says)
    }

    @Test
    fun tenSecondsInItGivesUpAsAMusicAppNotAnsweringWithTryAgain() = runTest {
        val entry = entry()
        entry.share(shared)
        after(Wait.GIVE_UP - 100.milliseconds)
        assertEquals(ShareEntry.State.Waiting(takingAWhile = true), entry.state.value)
        after(100.milliseconds)
        assertEquals(
            ShareEntry.State.Refused(Refusal(code = "musicAppNotAnswering", canRetry = true)),
            entry.state.value
        )
        assertTrue(entry.canTryAgain)
    }

    @Test
    fun aBopAfterTheGiveUpIsDropped() = runTest {
        val entry = entry()
        entry.share(shared)
        after(Wait.GIVE_UP)
        answers.single().complete(Answers.paste("bop/answers/saved/v1/bops/new-song.json"))
        after(5.seconds)
        assertEquals(
            ShareEntry.State.Refused(Refusal(code = "musicAppNotAnswering", canRetry = true)),
            entry.state.value
        )
    }

    /** Every refusal the Worker saved for a paste: Try again only for a look that failed and a music app not answering. */
    @Test
    fun tryAgainIsOfferedOnlyWhereItCanHelp() = runTest {
        val refusals =
            Answers.files("paste/answers/saved/v1/bops").associateWith(Answers::paste).filterValues {
                it is PasteOutcome.Refused
            }
        assertTrue(refusals.size > 10)
        for ((file, outcome) in refusals) {
            val entry = entry()
            entry.share(shared)
            runCurrent()
            answers.last().complete(outcome)
            runCurrent()
            assertEquals(
                file,
                file.substringAfterLast('/') in listOf("look-failed.json", "music-app-not-answering.json"),
                entry.canTryAgain
            )
        }
    }

    @Test
    fun tryAgainWaitsAgainForWhatWasShared() = runTest {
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
    fun aRefusalTryingAgainCanNotHelpIsNotSentAgain() = runTest {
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
    fun theActivityMadeAgainSharesNothingTwice() = runTest {
        val entry = entry()
        entry.share(shared)
        entry.share(shared)
        runCurrent()
        assertEquals(listOf(shared), sent)
    }

    /**
     * The wait's rule cases for a share. The bop is the saved new song's, a refusal a Tidal link's, one that can be tried
     * again a look that failed, and no answer what the API gives without one. The record's speed is read from the angles the
     * Share card draws it at, and the cover for the Second share sheet comes as late as it may.
     */
    @Test
    fun theShareEntrysWaitFollowsTheWaitsShareCases() {
        val cases =
            RuleCases.android("paste/cases/the-wait.json").filter {
                it.getValue("starts").jsonPrimitive.contentOrNull == "share"
            }
        assertTrue(cases.size >= 8)
        var shown by mutableStateOf<ShareEntry.State>(ShareEntry.State.Waiting(takingAWhile = false))
        val turntable = Turntable()
        // The record turns for ever: the test's clock moves only when told.
        compose.mainClock.autoAdvance = false
        compose.setContent { BoppinTheme { ShareCard(shown, tryAgain = {}, close = {}, turntable) } }
        for (case in cases) {
            followsTheShareCase(case) { state ->
                shown = state
                compose.waitForIdle()
                // The record eases to its speed first.
                compose.mainClock.advanceTimeBy(8_000)
                val before = turntable.degrees
                compose.mainClock.advanceTimeBy(1_000)
                val degreesASecond = (turntable.degrees - before).mod(360.0)
                val shows = compose.onAllNodesWithTag("record").fetchSemanticsNodes().isNotEmpty()
                if (shows) (degreesASecond / 6).roundToInt() else null
            }
        }
    }

    private fun followsTheShareCase(case: JsonObject, turnsPerMinute: (ShareEntry.State) -> Int?) = runTest {
        sent.clear()
        answers.clear()
        val then = case.getValue("then").jsonArray.map { it.jsonObject }
        val atS = case.getValue("atS").jsonPrimitive.double
        val entry = entry()
        val told = mutableListOf<String>()
        backgroundScope.launch(UnconfinedTestDispatcher(testScheduler)) {
            entry.state.collect { state ->
                when (state) {
                    is ShareEntry.State.Waiting ->
                        told +=
                            if (state.takingAWhile) "takingAWhile" else "pasteBoxBopping"

                    is ShareEntry.State.Refused -> told += RuleCases.told(state.refusal)

                    is ShareEntry.State.HandOver -> {}
                }
            }
        }
        val start = currentTime

        fun at(seconds: Double) {
            advanceTimeBy(start + (seconds * 1000).toLong() - currentTime)
            runCurrent()
        }
        entry.share(shared)
        runCurrent()
        for (event in then) {
            at(event.getValue("atS").jsonPrimitive.double)
            when (val comes = event.getValue("comes").jsonPrimitive.content) {
                "the bop" -> answers.last().complete(Answers.paste("bop/answers/saved/v1/bops/new-song.json"))

                "a refusal" -> answers.last().complete(
                    Answers.paste("paste/answers/saved/v1/bops/not-a-source-music-app.json")
                )

                "a refusal that can be tried again" -> answers.last().complete(
                    Answers.paste("paste/answers/saved/v1/bops/look-failed.json")
                )

                "no answer" -> answers.last().complete(PasteOutcome.Refused(Refusal.noConnection))

                "Try again" -> entry.tryAgain()

                else -> error("no event $comes")
            }
            runCurrent()
        }
        at(atS)
        val state = entry.state.value
        val waiting = state is ShareEntry.State.Waiting
        val actual =
            JsonObject(
                mapOf(
                    "is" to
                        JsonPrimitive(
                            when (state) {
                                is ShareEntry.State.Waiting -> "waiting"
                                is ShareEntry.State.Refused -> "refused"
                                is ShareEntry.State.HandOver -> "landed"
                            }
                        ),
                    "box" to JsonNull,
                    "ink" to JsonNull,
                    "clearButton" to JsonNull,
                    "pickedLabel" to JsonNull,
                    "asksFor" to
                        (
                            if (waiting) {
                                JsonPrimitive(
                                    if (sent.last() ==
                                        shared
                                    ) {
                                        "the share"
                                    } else {
                                        sent.last()
                                    }
                                )
                            } else {
                                JsonNull
                            }
                            ),
                    "note" to
                        (
                            (state as? ShareEntry.State.Refused)?.let { RuleCases.note(it.refusal) }?.let(
                                ::JsonPrimitive
                            )
                                ?: JsonNull
                            ),
                    "tryAgain" to JsonPrimitive(entry.canTryAgain),
                    "told" to JsonArray(told.map(::JsonPrimitive)),
                    "turnsPerMinute" to (turnsPerMinute(state)?.let(::JsonPrimitive) ?: JsonNull)
                )
            )
        val expected = JsonObject(case - setOf("builds", "starts", "then", "atS"))
        assertEquals(
            "share${then.joinToString("") { ", ${it.getValue("comes").jsonPrimitive.content} at ${it["atS"]} s" }}, at $atS s",
            expected,
            actual
        )
    }
}
