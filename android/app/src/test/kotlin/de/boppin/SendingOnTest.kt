package de.boppin

import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.currentTime
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

private const val LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
private const val LIVE = "bop/answers/saved/v1/bops/live"
private const val DEEZERS_REAL_LINK = "https://www.deezer.com/track/14408104"
private val DEEZER = MusicApp("deezer", "Deezer")

@RunWith(RobolectricTestRunner::class)
class SendingOnTest {
    private val asked = mutableListOf<String>()
    private val answers = mutableListOf<CompletableDeferred<PasteOutcome>>()
    private val messages = MutableSharedFlow<String>(extraBufferCapacity = 8)

    private val withARealLink by lazy { Answers.paste("bop/answers/saved/v1/bops/new-song.json") as PasteOutcome.Made }
    private val notASong by lazy { Answers.paste("paste/answers/saved/v1/bops/not-a-song.json") }
    private val lookFailed by lazy { Answers.paste("paste/answers/saved/v1/bops/look-failed.json") }

    private fun withASearchLink(looking: Boolean): PasteOutcome.Made {
        val bop = withARealLink.bop
        val searches =
            bop.musicApps.map {
                if (it.id == DEEZER.id) it.copy(url = "https://www.deezer.com/search/x", real = false) else it
            }
        return PasteOutcome.Made(bop.copy(musicApps = searches), looking)
    }

    private fun TestScope.sendingOn(
        handedIn: String = LINK,
        saved: MusicApp? = DEEZER,
        way: SendingOn.Way = SendingOn.Way.Shared
    ): SendingOn = SendingOn(
        this,
        handedIn,
        way,
        saved,
        makeBop = { text ->
            asked += text
            CompletableDeferred<PasteOutcome>().also { answers += it }.await()
        },
        liveBop = { bop, gotAt -> liveBop(bop, { messages }, gotAt) },
        timeSource = testScheduler.timeSource
    )

    private fun TestScope.after(by: Duration) {
        advanceTimeBy(by)
        runCurrent()
    }

    private fun live(name: String) = check(messages.tryEmit(Answers.message("$LIVE/$name.json")))

    @Test
    fun aSharedLinkIsSentOnAsTheRuleCasesSay() = followsTheCases(SendingOn.Way.Shared, atLeast = 30)

    @Test
    fun aCaughtLinkIsSentOnOrLeftAsTheRuleCasesSay() = followsTheCases(SendingOn.Way.Caught, atLeast = 20)

    private fun followsTheCases(way: SendingOn.Way, atLeast: Int) {
        val cases =
            RuleCases.android("bop/cases/sending-a-song-link-on.json").filter {
                it.getValue("way").jsonPrimitive.content == way.name.lowercase()
            }
        assertTrue(cases.size >= atLeast)
        for (case in cases) followsTheCase(case, way)
    }

    private fun followsTheCase(case: JsonObject, way: SendingOn.Way) = runTest {
        asked.clear()
        answers.clear()
        val saved = case.getValue("savedMusicApp").jsonPrimitive.contentOrNull?.let { MusicApp(it, it) }
        val sendingOn = sendingOn(case.getValue("handedIn").jsonPrimitive.content, saved, way)
        var stopped = false
        var end: SendingOn.State? = null
        var endedAt = Duration.ZERO
        backgroundScope.launch(UnconfinedTestDispatcher(testScheduler)) {
            sendingOn.state.collect {
                if (it is SendingOn.State.Waiting) return@collect
                end = it
                endedAt = currentTime.milliseconds
            }
        }
        for (event in case.getValue("events").jsonArray.map { it.jsonObject }) {
            after(event.time("atS")!! - currentTime.milliseconds)
            when (val comes = event.getValue("comes").jsonPrimitive.content) {
                "the bop with a real link" -> answers.last().complete(withARealLink)

                "the bop with a Search link, its look running" ->
                    answers.last().complete(withASearchLink(looking = true))

                "the bop with a Search link, no look running" ->
                    answers.last().complete(withASearchLink(looking = false))

                "a real link" -> live("snapshot")

                "a real link for another music app" -> live("link")

                "the look's done" -> live("done")

                "a refusal" -> answers.last().complete(notASong)

                "a refusal that can be tried again" -> answers.last().complete(lookFailed)

                "no answer" -> answers.last().complete(PasteOutcome.Refused(Refusal.noConnection))

                "Try again" -> sendingOn.tryAgain()

                "Close, Back or Home" -> {
                    stopped = true
                    sendingOn.stop()
                }

                else -> error("no event $comes")
            }
            runCurrent()
        }
        after(Wait.GIVE_UP * 2)
        val name = case.toString()
        assertEquals(name, case.getValue("then").jsonPrimitive.content, said(checkNotNull(end), stopped))
        assertEquals(name, case.time("atS"), endedAt)
        assertEquals(name, case.getValue("asksTheWorker").jsonPrimitive.boolean, asked.isNotEmpty())
    }

    private fun said(end: SendingOn.State, stopped: Boolean): String = when (end) {
        is SendingOn.State.Waiting -> "waiting"

        is SendingOn.State.Refused -> when {
            end.refusal.isNoAnswer -> "show Try again alone"
            end.refusal.canRetry -> "say why, with Try again"
            else -> "say why"
        }

        is SendingOn.State.OpensTheLinkAsItIs -> "open the link as it is"

        is SendingOn.State.OpensTheBopsLink -> "open the bop's link"

        is SendingOn.State.ShowsTheBopPage -> "show the bop page"

        is SendingOn.State.StepsAside -> "step aside"

        SendingOn.State.PicksAMusicApp -> "pick a music app"

        SendingOn.State.EndsWithNothing -> if (stopped) "nothing" else "end without a word"
    }

    @Test
    fun theWholeMessageGoesToTheWorkerAndTheBopsLinkOpens() = runTest {
        val message = "Listen: $LINK"
        val sendingOn = sendingOn(message)
        runCurrent()
        answers.single().complete(withARealLink)
        runCurrent()
        assertEquals(listOf(message), asked)
        assertEquals(SendingOn.State.OpensTheBopsLink(DEEZERS_REAL_LINK, "Ab3dE9xZ"), sendingOn.state.value)
    }

    @Test
    fun aLinkAlreadyInTheSavedMusicAppOpensWithoutTheWordsAndPunctuationAroundIt() = runTest {
        for (message in listOf(DEEZERS_REAL_LINK, "Listen: $DEEZERS_REAL_LINK.", "This one ($DEEZERS_REAL_LINK)!")) {
            assertEquals(
                message,
                SendingOn.State.OpensTheLinkAsItIs(DEEZERS_REAL_LINK),
                sendingOn(message).state.value
            )
        }
        assertEquals(emptyList<String>(), asked)
    }

    @Test
    fun textLongerThanAPasteEndsWithNothing() = runTest {
        val tooLong = LINK.padEnd(PasteBoxRules.LONGEST_PASTE + 1, 'x')
        assertEquals(SendingOn.State.EndsWithNothing, sendingOn(tooLong).state.value)
        assertEquals(emptyList<String>(), asked)
    }

    @Test
    fun aCaughtLinkLongerThanAPasteIsLeftAsItCame() = runTest {
        val tooLong = LINK.padEnd(PasteBoxRules.LONGEST_PASTE + 1, 'x')
        assertEquals(
            SendingOn.State.StepsAside(tooLong),
            sendingOn(tooLong, way = SendingOn.Way.Caught).state.value
        )
        assertEquals(emptyList<String>(), asked)
    }

    @Test
    fun aCaughtNonHttpsOrUncaughtAddressEndsWithNothingInsteadOfSteppingAside() = runTest {
        val rejected = listOf(
            "file:///etc/passwd?$LINK",
            "javascript:alert('$LINK')",
            "tel:+4912345?$LINK",
            "content://de.boppin.covers/Ab3dE9xZ.jpg?$LINK",
            "intent:#Intent;scheme=https;S.url=$LINK;end",
            "http://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
            "spotify:track:4uLU6hMCjMI75M1A2tKUQC",
            "https://evil.example/track/1",
            "https://someone@open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
            "not a link"
        )
        for (saved in listOf(DEEZER, null)) {
            for (handedIn in rejected) {
                assertEquals(
                    "$saved / $handedIn",
                    SendingOn.State.EndsWithNothing,
                    sendingOn(handedIn, saved = saved, way = SendingOn.Way.Caught).state.value
                )
            }
        }
        assertEquals(emptyList<String>(), asked)
    }

    @Test
    fun tryAgainAsksAgainAndStartsANew10Seconds() = runTest {
        val sendingOn = sendingOn()
        after(Wait.GIVE_UP)
        assertEquals(SendingOn.State.Refused(Refusal.musicAppNotAnswering), sendingOn.state.value)
        sendingOn.tryAgain()
        runCurrent()
        assertEquals(SendingOn.State.Waiting(DEEZER, takingAWhile = false), sendingOn.state.value)
        assertEquals(listOf(LINK, LINK), asked)
        after(Wait.GIVE_UP - 100.milliseconds)
        assertEquals(SendingOn.State.Waiting(DEEZER, takingAWhile = true), sendingOn.state.value)
        after(100.milliseconds)
        assertEquals(SendingOn.State.Refused(Refusal.musicAppNotAnswering), sendingOn.state.value)
    }

    @Test
    fun anAnswerToTheFirstTryIsDroppedInTheSecond() = runTest {
        val sendingOn = sendingOn()
        after(Wait.GIVE_UP)
        sendingOn.tryAgain()
        runCurrent()
        answers.first().complete(withARealLink)
        after(1.seconds)
        assertEquals(SendingOn.State.Waiting(DEEZER, takingAWhile = false), sendingOn.state.value)
        sendingOn.stop()
    }

    @Test
    fun aRefusalTryingAgainCanNotHelpIsNotSentAgain() = runTest {
        val sendingOn = sendingOn()
        runCurrent()
        answers.single().complete(notASong)
        runCurrent()
        sendingOn.tryAgain()
        runCurrent()
        assertTrue(sendingOn.state.value is SendingOn.State.Refused)
        assertEquals(listOf(LINK), asked)
    }

    @Test
    fun stoppedALateAnswerAndALateLiveLinkOpenNothing() = runTest {
        val beforeTheAnswer = sendingOn()
        after(3.seconds)
        beforeTheAnswer.stop()
        answers.single().complete(withARealLink)
        after(20.seconds)
        assertEquals(SendingOn.State.EndsWithNothing, beforeTheAnswer.state.value)

        val whileItLooks = sendingOn()
        runCurrent()
        answers.last().complete(withASearchLink(looking = true))
        after(3.seconds)
        whileItLooks.stop()
        live("snapshot")
        after(20.seconds)
        assertEquals(SendingOn.State.EndsWithNothing, whileItLooks.state.value)
    }

    @Test
    fun aScreenReaderHearsWhereItOpensThenThatItTakesAWhileInEnglishAndGerman() = runTest {
        val sendingOn = sendingOn()
        val said = mutableListOf<String>()
        for (at in listOf(1.9.seconds, 100.milliseconds)) {
            after(at)
            for (language in listOf("en", "de")) {
                said += (sendingOn.state.value as SendingOn.State.Waiting).said(resourcesIn(language))
            }
        }
        assertEquals(
            listOf(
                "Opening in Deezer",
                "Wird in Deezer geöffnet",
                "A music app is taking a while.",
                "Eine Musik-App braucht gerade etwas länger."
            ),
            said
        )
        sendingOn.stop()
    }
}
