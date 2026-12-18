package de.boppin

import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.currentTime
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.double
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

private const val LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
private const val NEWER_LINK = "https://www.deezer.com/track/14408104"
private const val WORDS = "blinding"
private val CLAIMED = ClaimedLink("Ab3dE9xZ", browserOnly = false)
private val DEEZER = MusicApp("deezer", "Deezer")

/** A paste's wait, by the test's own clock: what the box holds, what the record tells a screen reader, and how it ends. */
class TheWaitTest {
    private val pasted = mutableListOf<String>()

    /** Each paste's answer, given when the test says so. */
    private val answers = mutableListOf<CompletableDeferred<PasteOutcome>>()

    private val newSong by lazy { Answers.paste("bop/answers/saved/v1/bops/new-song.json") }

    /** Can be tried again. */
    private val lookFailed by lazy { Answers.paste("paste/answers/saved/v1/bops/look-failed.json") }

    /** Can't be tried again. */
    private val notASourceMusicApp by lazy { Answers.paste("paste/answers/saved/v1/bops/not-a-source-music-app.json") }

    private val knownBop by lazy { Answers.read("bop/answers/saved/v1/bops/read/known-bop.json") }

    /** Can't be tried again. */
    private val noSuchBop by lazy { Answers.read("bop/answers/saved/v1/bops/read/no-such-bop.json") }

    private fun TestScope.pasteBox(): PasteBox = PasteBox(
        this,
        makeBop = { text ->
            pasted += text
            CompletableDeferred<PasteOutcome>().also { answers += it }.await()
        },
        liveBop = { _, _ -> emptyFlow() },
        suggest = { Answers.suggestions("words.json") },
        readBop = { id ->
            pasted += "read $id"
            CompletableDeferred<PasteOutcome>().also { answers += it }.await()
        }
    )

    private fun TestScope.after(by: Duration) {
        advanceTimeBy(by)
        runCurrent()
    }

    @Test
    fun aPasteWaitsWithTheBoxHoldingItAndTheRecordSayingBopping() = runTest {
        val box = pasteBox()
        box.changed(LINK)
        runCurrent()
        assertEquals(PasteBox.State.Waiting(takingAWhile = false), box.state.value)
        assertEquals(R.string.pasteBoxBopping, (box.state.value as PasteBox.State.Waiting).says)
        assertEquals(LINK, box.text)
        assertEquals(listOf(LINK), pasted)
    }

    @Test
    fun twoSecondsInTheRecordSaysAMusicAppIsTakingAWhile() = runTest {
        val box = pasteBox()
        box.changed(LINK)
        after(1.9.seconds)
        assertEquals(PasteBox.State.Waiting(takingAWhile = false), box.state.value)
        after(100.milliseconds)
        assertEquals(PasteBox.State.Waiting(takingAWhile = true), box.state.value)
        assertEquals(R.string.takingAWhile, (box.state.value as PasteBox.State.Waiting).says)
    }

    @Test
    fun tenSecondsInTheWaitGivesUpAsAMusicAppNotAnsweringThatCanBeTriedAgain() = runTest {
        val box = pasteBox()
        box.changed(LINK)
        after(Wait.GIVE_UP - 100.milliseconds)
        assertEquals(PasteBox.State.Waiting(takingAWhile = true), box.state.value)
        after(100.milliseconds)
        assertEquals(
            PasteBox.State.Refused(Refusal(code = "musicAppNotAnswering", canRetry = true)),
            box.state.value
        )
        assertEquals(LINK, box.text)
    }

    @Test
    fun aBopAfterTheGiveUpIsDropped() = runTest {
        val box = pasteBox()
        box.changed(LINK)
        after(Wait.GIVE_UP)
        answers.single().complete(newSong)
        after(5.seconds)
        assertEquals(
            PasteBox.State.Refused(Refusal(code = "musicAppNotAnswering", canRetry = true)),
            box.state.value
        )
    }

    @Test
    fun backDuringAWaitStopsItWithThePasteInTheBoxAndNoNote() = runTest {
        val box = pasteBox()
        box.changed(LINK)
        after(3.seconds)
        box.back()
        assertEquals(PasteBox.State.Ready, box.state.value)
        assertEquals(LINK, box.text)
        answers.single().complete(newSong)
        after(1.seconds)
        assertEquals(PasteBox.State.Ready, box.state.value)
    }

    @Test
    fun tryAgainWaitsAgainForTheRefusedPaste() = runTest {
        val box = pasteBox()
        box.changed(LINK)
        after(1.seconds)
        answers.single().complete(lookFailed)
        runCurrent()
        assertEquals(PasteBox.State.Refused(Refusal(code = "lookFailed", canRetry = true)), box.state.value)
        box.tryAgain()
        runCurrent()
        assertEquals(PasteBox.State.Waiting(takingAWhile = false), box.state.value)
        assertEquals(LINK, box.text)
        assertEquals(listOf(LINK, LINK), pasted)
    }

    @Test
    fun aRefusedPickLeavesTheTypedWordsInTheBoxAndTryAgainAsksForThePickAgain() = runTest {
        val box = pasteBox()
        for (end in 1.."blinding".length) box.changed("blinding".take(end))
        after(1.seconds)
        val song = (box.panel.value as PasteBox.Panel.Songs).songs.first()
        val pick = song.link
        box.pick(song)
        runCurrent()
        assertEquals(PasteBox.State.Waiting(takingAWhile = false, cover = song.cover), box.state.value)
        assertEquals(PasteBox.Panel.None, box.panel.value)
        assertEquals("blinding", box.text)
        answers.single().complete(lookFailed)
        runCurrent()
        assertEquals("blinding", box.text)
        box.tryAgain()
        runCurrent()
        assertEquals(listOf(pick, pick), pasted)
        assertEquals("blinding", box.text)
    }

    @Test
    fun anAnswerToAWaitANewerOneReplacedIsDropped() = runTest {
        val box = pasteBox()
        box.changed(LINK)
        after(Wait.GIVE_UP)
        box.tryAgain()
        after(1.seconds)
        answers.first().complete(newSong)
        runCurrent()
        assertEquals(PasteBox.State.Waiting(takingAWhile = false), box.state.value)
        answers.last().complete(newSong)
        runCurrent()
        assertEquals(
            PasteBox.State.Made(Answers.bop("bop/answers/saved/v1/bops/new-song.json"), looking = true),
            box.state.value
        )
    }

    /**
     * The rule cases the boppin app follows, for a paste, a pick and a Claimed link; the Share entry's are
     * `ShareEntryTest`'s. For a paste or a pick the bop is the saved new song's, a refusal a Tidal link's; for a Claimed
     * link the bop is the saved known bop's read, a refusal a missing bop's. One that can be tried again is a look that
     * failed, and no answer is what the API gives without one. What a screen reader is told is what the record says, each
     * refusal's note, and Try again where it shows alone.
     */
    @Test
    fun theWaitFollowsItsRuleCases() {
        val cases =
            RuleCases.android("paste/cases/the-wait.json").filter {
                it.getValue("starts").jsonPrimitive.contentOrNull != "share"
            }
        assertEquals(
            setOf(null, "paste", "pick", "Claimed link", "Claimed link, Saved music app"),
            cases.map { it.getValue("starts").jsonPrimitive.contentOrNull }.toSet()
        )
        assertTrue(cases.size > 40)
        for (case in cases) followsTheCase(case)
    }

    private fun followsTheCase(case: JsonObject) = runTest {
        pasted.clear()
        answers.clear()
        val starts = case.getValue("starts").jsonPrimitive.contentOrNull
        val then = case.getValue("then").jsonArray.map { it.jsonObject }
        val atS = case.getValue("atS").jsonPrimitive.double
        val box = pasteBox()
        val claimed = starts?.startsWith("Claimed link") == true
        val told = mutableListOf<String>()
        backgroundScope.launch(UnconfinedTestDispatcher(testScheduler)) {
            box.state.collect { state ->
                when (state) {
                    is PasteBox.State.Waiting -> told += said.getValue(state.says)
                    is PasteBox.State.Refused -> told += RuleCases.told(state.refusal)
                    else -> {}
                }
            }
        }
        var song: Suggestion? = null
        if (starts == "pick") {
            for (end in 1..WORDS.length) box.changed(WORDS.take(end))
            after(1.seconds)
            song = (box.panel.value as PasteBox.Panel.Songs).songs.first()
        }
        val pick = song?.link
        val start = currentTime

        fun at(seconds: Double) {
            advanceTimeBy(start + (seconds * 1000).toLong() - currentTime)
            runCurrent()
        }
        when (starts) {
            "paste" -> box.changed(LINK)
            "pick" -> box.pick(checkNotNull(song))
            "Claimed link" -> box.open(CLAIMED, savedMusicApp = null)
            "Claimed link, Saved music app" -> box.open(CLAIMED, savedMusicApp = DEEZER)
        }
        runCurrent()
        var tapped = false
        for (event in then) {
            at(event.getValue("atS").jsonPrimitive.double)
            val to = event["to"]?.jsonPrimitive?.int
            val answer = { outcome: PasteOutcome ->
                (if (to == null) answers.last() else answers[to - 1]).complete(outcome)
            }
            when (val comes = event.getValue("comes").jsonPrimitive.content) {
                "the bop" -> answer(if (claimed) knownBop else newSong)

                "a refusal" -> answer(if (claimed) noSuchBop else notASourceMusicApp)

                "a refusal that can be tried again" -> answer(lookFailed)

                "no answer" -> answer(PasteOutcome.Refused(Refusal.noConnection))

                // As the screen's Back does: from the Bop page it leaves it.
                "Back" -> if (box.state.value is PasteBox.State.Made) box.leftBopPage() else box.back()

                "Try again" -> box.tryAgain()

                "a change to the box" -> box.changed("the changed text")

                "a newer paste" -> box.changed(NEWER_LINK)

                "a tap on the record" -> tapped = !tapped

                else -> error("no event $comes")
            }
            runCurrent()
        }
        at(atS)
        val state = box.state.value
        val waiting = state is PasteBox.State.Waiting
        val named =
            mapOf(
                LINK to "the paste",
                NEWER_LINK to "the newer paste",
                WORDS to "the typed words",
                pick to "the pick",
                "read ${CLAIMED.id}" to "the Claimed link"
            )
        // The Receiver's Bop page comes over the Claimed link's screen, which covers the first one.
        val covered = (state as? PasteBox.State.Made)?.maker == false
        val text = if (covered) null else box.text.ifEmpty { "nothing" }.let { named[it] ?: it }
        val actual =
            JsonObject(
                mapOf(
                    "is" to
                        text(
                            when (state) {
                                PasteBox.State.Ready -> "at rest"
                                is PasteBox.State.Waiting -> "waiting"
                                is PasteBox.State.Refused -> "refused"
                                is PasteBox.State.Made -> "landed"
                            }
                        ),
                    "box" to text(text),
                    "ink" to
                        text(
                            if (text == null || text == "nothing") {
                                null
                            } else if (state.holdsBox) {
                                "grey"
                            } else {
                                "full"
                            }
                        ),
                    "clearButton" to
                        (
                            if (covered) {
                                JsonNull
                            } else {
                                JsonPrimitive(
                                    PasteBoxRules.showsClearButton(box.text, held = state.holdsBox)
                                )
                            }
                            ),
                    "pickedLabel" to
                        (
                            if (covered) {
                                JsonNull
                            } else {
                                JsonPrimitive(
                                    song != null && RecordGoal.of(state).label == checkNotNull(song.cover)
                                )
                            }
                            ),
                    "asksFor" to text(if (waiting) named[pasted.last()] ?: pasted.last() else null),
                    "note" to text((state as? PasteBox.State.Refused)?.let { RuleCases.note(it.refusal) }),
                    "tryAgain" to JsonPrimitive(box.canTryAgain),
                    "told" to JsonArray(told.map(::JsonPrimitive)),
                    "turnsPerMinute" to
                        JsonPrimitive(Turntable.turnsPerMinute(waiting = waiting, tapped = tapped).toInt())
                )
            )
        val expected = JsonObject(case - setOf("builds", "starts", "then", "atS"))
        assertEquals(
            "${starts ?: "no wait"}${then.joinToString("") {
                ", ${it.getValue("comes").jsonPrimitive.content} at ${it["atS"]} s"
            }}, at $atS s",
            expected,
            actual
        )
    }

    /** What the record tells a screen reader, by the texts' names. */
    private val said =
        mapOf(
            R.string.pasteBoxBopping to "pasteBoxBopping",
            R.string.takingAWhile to "takingAWhile",
            R.string.openingIn to "openingIn",
            R.string.boppinTakingAWhile to "boppinTakingAWhile"
        )

    private fun text(value: String?): JsonElement = value?.let(::JsonPrimitive) ?: JsonNull
}
