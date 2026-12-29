package de.boppin

import androidx.compose.runtime.mutableStateOf
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.asFlow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

private const val LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
private const val NEW_SONG = "bop/answers/saved/v1/bops/new-song.json"

class PasteBoxTest {
    private val pasted = mutableListOf<String>()
    private val listenedFor = mutableListOf<Bop>()

    private var live: (Bop) -> Flow<Bop> = { emptyFlow() }

    private fun TestScope.pasteBox(path: String): PasteBox = PasteBox(
        this,
        makeBop = { text ->
            pasted += text
            Answers.paste(path, text)
        },
        liveBop = { bop, _ ->
            listenedFor += bop
            live(bop)
        }
    )

    private fun made(path: String) = PasteBox.State.Made(Answers.bop(path), looking = true)

    @Test
    fun aPastedLinkBopsAtOnceAndTheMakerLandsOnItsBopPage() = runTest {
        val box = pasteBox(NEW_SONG)
        box.changed(LINK)
        advanceUntilIdle()
        assertEquals(made(NEW_SONG), box.state.value)
        assertEquals(listOf(LINK), pasted)
    }

    @Test
    fun aLinkPastedOverAnotherBopsAtOnce() = runTest {
        val box = pasteBox(NEW_SONG)
        val apple = "https://music.apple.com/de/album/x/1559885420?i=1559885421"
        for (end in 1..apple.length) box.changed(apple.take(end))
        box.changed(LINK)
        advanceUntilIdle()
        assertEquals(made(NEW_SONG), box.state.value)
        assertEquals(listOf(LINK), pasted)
    }

    @Test
    fun aLinkTypedALetterAtATimeWaitsForReturn() = runTest {
        val box = pasteBox(NEW_SONG)
        for (end in 1..LINK.length) box.changed(LINK.take(end))
        advanceUntilIdle()
        assertEquals(PasteBox.State.Ready, box.state.value)
        box.submit()
        advanceUntilIdle()
        assertEquals(made(NEW_SONG), box.state.value)
        assertEquals(listOf(LINK), pasted)
    }

    @Test
    fun returnOnWordsOrAnEmptyBoxSendsNothing() = runTest {
        val box = pasteBox(NEW_SONG)
        box.changed("   ")
        box.submit()
        box.changed("never gonna give you up")
        box.submit()
        advanceUntilIdle()
        assertEquals(PasteBox.State.Ready, box.state.value)
        assertTrue(pasted.isEmpty())
    }

    @Test
    fun aRefusalShowsUnderTheBoxWithTryAgainOnlyWhereItCanHelp() = runTest {
        val box = pasteBox("paste/answers/saved/v1/bops/not-a-source-music-app.json")
        box.changed("https://tidal.com/track/1")
        advanceUntilIdle()
        assertEquals("notASourceMusicApp", (box.state.value as PasteBox.State.Refused).refusal.code)
        assertFalse(box.canTryAgain)
        box.tryAgain()
        advanceUntilIdle()
        assertEquals(listOf("https://tidal.com/track/1"), pasted)
    }

    @Test
    fun tryAgainSendsTheSamePasteOnceMore() = runTest {
        val box = pasteBox("paste/answers/saved/v1/bops/music-app-not-answering.json")
        box.changed(LINK)
        advanceUntilIdle()
        assertTrue(box.canTryAgain)
        box.tryAgain()
        advanceUntilIdle()
        assertEquals(listOf(LINK, LINK), pasted)
        assertTrue(box.state.value is PasteBox.State.Refused)
    }

    @Test
    fun aRefusalGoesOnceTheBoxChanges() = runTest {
        val box = pasteBox("paste/answers/saved/v1/bops/not-a-link.json")
        box.changed(LINK)
        advanceUntilIdle()
        box.changed(LINK.dropLast(1))
        assertEquals(PasteBox.State.Ready, box.state.value)
    }

    @Test
    fun aSecondPasteWhileBoppingIsNotSent() = runTest {
        val box = pasteBox(NEW_SONG)
        box.changed(LINK)
        box.changed("")
        box.changed(LINK)
        box.submit()
        advanceUntilIdle()
        assertEquals(listOf(LINK), pasted)
    }

    @Test
    fun theBoxHoldsItsTextInTheStateItIsGiven() = runTest {
        val kept = mutableStateOf("never")
        val box =
            PasteBox(this, makeBop = { Answers.paste(NEW_SONG) }, liveBop = { _, _ -> emptyFlow() }, text = kept)
        assertEquals("never", box.text)
        box.changed("never gonna")
        assertEquals("never gonna", kept.value)
    }

    @Test
    fun backFromTheBopPageTheBoxIsReady() = runTest {
        val box = pasteBox(NEW_SONG)
        box.changed(LINK)
        advanceUntilIdle()
        box.leftBopPage()
        assertEquals(PasteBox.State.Ready, box.state.value)
    }

    @Test
    fun whileTheLookRunsEachRealLinkReplacesItsSearchLinkOnTheBopPage() = runTest {
        val messages =
            listOf("snapshot", "link", "done").map { Answers.message("bop/answers/saved/v1/bops/live/$it.json") }
        live = { bop -> liveBop(bop, { messages.asFlow() }, testScheduler.timeSource.markNow()) }
        val box = pasteBox(NEW_SONG)
        box.changed(LINK)
        advanceUntilIdle()
        val made = box.state.value as PasteBox.State.Made
        assertEquals(listOf(Answers.bop(NEW_SONG)), listenedFor)
        assertEquals("https://tidal.com/track/490851477", made.bop.musicApps.first { it.id == "tidal" }.url)
        assertTrue(made.bop.musicApps.first { it.id == "youtube" }.real)
    }

    @Test
    fun aBopWithNoLookRunningIsNotListenedFor() = runTest {
        val box = pasteBox("bop/answers/saved/v1/bops/known-song.json")
        box.changed(LINK)
        advanceUntilIdle()
        assertEquals(false, (box.state.value as PasteBox.State.Made).looking)
        assertTrue(listenedFor.isEmpty())
    }

    @Test
    fun leavingTheBopPageStopsListening() = runTest {
        var closed = false
        live = {
            flow {
                try {
                    awaitCancellation()
                } finally {
                    closed = true
                }
            }
        }
        val box = pasteBox(NEW_SONG)
        box.changed(LINK)
        advanceUntilIdle()
        assertFalse(closed)
        box.leftBopPage()
        advanceUntilIdle()
        assertTrue(closed)
        assertEquals(PasteBox.State.Ready, box.state.value)
    }

    @Test
    fun whatArrivingTextDoesFollowsTheLinkRowRuleCases() {
        val cases = RuleCases.android("paste/cases/link-row.json")
        assertTrue(cases.size > 10)
        val then = mapOf(
            "bop" to PasteBoxRules.OnArrival.Bop,
            "link row" to PasteBoxRules.OnArrival.LinkRow,
            "isrc row" to PasteBoxRules.OnArrival.IsrcRow,
            "no row" to PasteBoxRules.OnArrival.NoRow
        )
        for (case in cases) {
            val text = case.getValue("text").jsonPrimitive.content
            val arrived = case.getValue("arrived").jsonPrimitive.content
            assertEquals(
                "$text, $arrived",
                then.getValue(case.getValue("then").jsonPrimitive.content),
                PasteBoxRules.onArrival(text, pasted = arrived == "pasted")
            )
        }
    }

    @Test
    fun linkExtractionRequiresABoundaryAndTrimsTrailingPunctuation() {
        assertEquals(null, PasteBoxRules.linkIn("javascript:https://open.spotify.com/track/1"))
        assertEquals(null, PasteBoxRules.linkIn("ftp://example.com/?next=https://open.spotify.com/track/1"))
        assertEquals(
            "https://open.spotify.com/track/1",
            PasteBoxRules.linkIn("(https://open.spotify.com/track/1).")
        )
    }

    @Test
    fun suggestionsAreAskedForAsTheSongSearchLetterRuleCasesSay() {
        val cases = RuleCases.android("paste/cases/song-search-letters.json")
        assertTrue(cases.size > 5)
        for (case in cases) {
            val text = case.getValue("text").jsonPrimitive.content
            assertEquals(
                "\"$text\"",
                case.getValue("asks").jsonPrimitive.contentOrNull,
                PasteBoxRules.songsAskedFor(text)
            )
        }
    }

    @Test
    fun howTextArrivedFollowsTheTypedOrPastedRuleCases() {
        val cases = RuleCases.android("paste/cases/typed-or-pasted.json")
        assertTrue(cases.size > 10)
        for (case in cases) {
            val before = case.getValue("before").jsonPrimitive.content
            val after = case.getValue("after").jsonPrimitive.content
            val arrived = if (PasteBoxRules.arrivedPasted(before, after)) "pasted" else "typed"
            assertEquals("$before → $after", case.getValue("arrived").jsonPrimitive.content, arrived)
        }
    }

    @Test
    fun aPasteOrTypingFollowsTheLongestPasteRuleCases() = runTest {
        val cases =
            RuleCases.android("paste/cases/longest-paste.json").filter {
                it.getValue("via").jsonPrimitive.content != "share"
            }
        assertTrue(cases.size >= 5)
        for (case in cases) {
            val text = RuleCases.padded(case)
            val asked = mutableListOf<String>()
            pasted.clear()
            val box =
                PasteBox(
                    this,
                    makeBop = { paste ->
                        pasted += paste
                        awaitCancellation()
                    },
                    liveBop = { _, _ -> emptyFlow() },
                    suggest = { words ->
                        asked += words
                        SuggestionsOutcome.Songs(emptyList())
                    }
                )
            when (case.getValue("via").jsonPrimitive.content) {
                "paste" -> box.changed(text)
                else -> for (end in 1..text.length) box.changed(text.take(end))
            }
            advanceTimeBy(PasteBox.PAUSE * 2)
            runCurrent()
            val what = "${case.getValue("via").jsonPrimitive.content} of ${text.length}"
            assertEquals(what, text, box.text)
            when (val then = case.getValue("then").jsonPrimitive.content) {
                "a wait" -> {
                    assertTrue(what, box.state.value is PasteBox.State.Waiting)
                    assertEquals(what, listOf(text), pasted)
                }

                "Suggestions asked for" -> {
                    assertEquals(what, listOf(text.trim()), asked)
                    assertTrue(what, pasted.isEmpty())
                }

                "nothing" -> {
                    assertEquals(what, PasteBox.State.Ready, box.state.value)
                    assertEquals(what, PasteBox.Panel.None, box.panel.value)
                    assertTrue(what, pasted.isEmpty() && asked.isEmpty())
                }

                else -> error("no outcome $then")
            }
            box.back()
        }
    }

    @Test
    fun theClearButtonShowsOnceTheBoxHoldsTextAndNeverDuringAWait() {
        assertFalse(PasteBoxRules.showsClearButton("", held = false))
        assertTrue(PasteBoxRules.showsClearButton(" ", held = false))
        assertFalse(PasteBoxRules.showsClearButton(LINK, held = true))
    }

    @Test
    fun theClearButtonEmptiesTheBoxAndTakesARefusalsNoteAway() = runTest {
        val box = pasteBox("paste/answers/saved/v1/bops/not-a-link.json")
        box.changed(LINK)
        advanceUntilIdle()
        assertTrue(box.state.value is PasteBox.State.Refused)
        box.clear()
        assertEquals("", box.text)
        assertEquals(PasteBox.State.Ready, box.state.value)
        assertEquals(PasteBox.Panel.None, box.panel.value)
    }

    @Test
    fun boxEditsSubmitAndPicksAreIgnoredWhileOnTheBopPage() = runTest {
        val box = pasteBox(NEW_SONG)
        box.changed(LINK)
        advanceUntilIdle()
        val initial = box.state.value
        assertEquals(made(NEW_SONG), initial)

        box.changed("https://www.deezer.com/track/14408104")
        box.changed("something else")
        box.submit()
        box.pick("https://www.deezer.com/track/14408104")
        box.clear()
        advanceUntilIdle()

        assertEquals(initial, box.state.value)
        assertEquals(LINK, box.text)
        assertEquals(listOf(LINK), pasted)
    }

    @Test
    fun startingANewWaitCancelsPreviousListeningAndIgnoresMismatchedBopEmissions() = runTest {
        val firstBop = Answers.bop(NEW_SONG)
        val secondBop = firstBop.copy(id = "Zz9yX8wV", title = "Second Song")
        val firstLive = MutableSharedFlow<Bop>()
        var firstClosed = false
        val readAnswer = CompletableDeferred<PasteOutcome>()
        val box =
            PasteBox(
                this,
                makeBop = { PasteOutcome.Made(firstBop, looking = true) },
                liveBop = { bop, _ ->
                    if (bop.id == firstBop.id) {
                        flow {
                            try {
                                firstLive.collect { emit(it) }
                            } finally {
                                firstClosed = true
                            }
                        }
                    } else {
                        emptyFlow()
                    }
                },
                readBop = { readAnswer.await() }
            )
        box.changed(LINK)
        runCurrent()
        assertEquals(PasteBox.State.Made(firstBop, looking = true), box.state.value)
        assertFalse(firstClosed)

        box.open(ClaimedLink(secondBop.id, neverAutoOpens = false), savedMusicApp = null)
        runCurrent()
        assertTrue(firstClosed)

        readAnswer.complete(PasteOutcome.Made(secondBop, looking = false))
        runCurrent()
        assertEquals(PasteBox.State.Made(secondBop, looking = false, maker = false), box.state.value)
    }
}
