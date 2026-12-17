package de.boppin

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds

private const val NEW_SONG = "bop/answers/saved/v1/bops/new-song.json"
private const val LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"

private val PAUSE = PasteBox.PAUSE

private fun suggestions(file: String): SuggestionsOutcome = Answers.suggestions(file)

class SongSearchTest {
    private val asked = mutableListOf<String>()
    private val pasted = mutableListOf<String>()
    private val newSong by lazy { Answers.paste(NEW_SONG) }

    /** A Paste box whose Suggestions are the saved answer `suggestions/<file>` and whose pastes all make the new song's bop. */
    private fun TestScope.songSearch(suggesting: String): PasteBox {
        val answer = suggestions(suggesting)
        return PasteBox(
            this,
            makeBop = { text ->
                pasted += text
                newSong
            },
            liveBop = { _, _ -> emptyFlow() },
            suggest = { words ->
                asked += words
                answer
            },
        )
    }

    /** Types `text` after `from`, a letter at a time, each after the pause, as a person who looks at what shows. */
    private fun TestScope.typeSlowly(text: String, into: PasteBox, from: String = ""): String {
        var now = from
        for (letter in text) {
            now += letter
            into.changed(now)
            advanceTimeBy(PAUSE + 1.milliseconds)
            runCurrent()
        }
        return now
    }

    /** Types `text` a letter at a time, faster than the pause. */
    private fun TestScope.typeQuickly(text: String, into: PasteBox): String {
        var now = ""
        for (letter in text) {
            now += letter
            into.changed(now)
            advanceTimeBy(PAUSE / 3)
        }
        advanceUntilIdle()
        return now
    }

    private fun PasteBox.songs(): List<Suggestion> = (panel.value as? PasteBox.Panel.Songs ?: error("no Suggestions: ${panel.value}")).songs

    @Test
    fun typedWordsGetUpToFiveSuggestionsAskedForFromThreeLetters() =
        runTest {
            val box = songSearch("words.json")
            typeSlowly("blinding", box)
            assertEquals(listOf("bli", "blin", "blind", "blindi", "blindin", "blinding"), asked)
            assertEquals(listOf("The Weeknd", "Emily Dawn", "Tebey", "Victoria Voss", "Loi"), box.songs().map { it.artist })
            assertEquals(PasteBox.State.Ready, box.state.value)
        }

    @Test
    fun wordsTypedFasterThanThePauseAreAskedForOnceTypingPauses() =
        runTest {
            val box = songSearch("words.json")
            typeQuickly("blinding", box)
            assertEquals(listOf("blinding"), asked)
            assertEquals(5, box.songs().size)
        }

    @Test
    fun pickingASuggestionPastesItsLinkAndLandsOnTheMakersBopPage() =
        runTest {
            val box = songSearch("words.json")
            typeSlowly("blinding", box)
            box.pick(box.songs()[0].link)
            advanceUntilIdle()
            assertEquals(PasteBox.State.Made(Answers.bop(NEW_SONG), looking = true), box.state.value)
            assertEquals(PasteBox.Panel.None, box.panel.value)
            assertEquals(listOf("https://www.deezer.com/track/908604612"), pasted)
        }

    @Test
    fun pastedWordsAreAskedForAsTypedOnesAre() =
        runTest {
            val box = songSearch("words.json")
            box.changed("blinding lights")
            advanceUntilIdle()
            assertEquals(listOf("blinding lights"), asked)
            assertEquals(PasteBox.State.Ready, box.state.value)
            assertTrue(pasted.isEmpty())
        }

    @Test
    fun wordsNoSongIsFoundForSayNoneFound() =
        runTest {
            val box = songSearch("none-found.json")
            typeQuickly("qqqqzzz", box)
            assertEquals(PasteBox.Panel.Note(PasteBox.Note.NoneFound), box.panel.value)
        }

    // Until the box holds a link, its start is words and is asked for, as on boppin.de.
    @Test
    fun aTypedLinkGetsTheBopThisLinkRowAndPickingItLandsOnTheBopPage() =
        runTest {
            val box = songSearch("words.json")
            typeSlowly(LINK, box)
            assertEquals(PasteBox.Panel.LinkRow(LINK, isrc = false), box.panel.value)
            assertEquals(PasteBox.State.Ready, box.state.value)
            assertEquals("https://", asked.last())
            box.pick(LINK)
            advanceUntilIdle()
            assertEquals(PasteBox.State.Made(Answers.bop(NEW_SONG), looking = true), box.state.value)
            assertEquals(listOf(LINK), pasted)
        }

    @Test
    fun aPastedLinkGetsNoRowAndBopsAtOnce() =
        runTest {
            val box = songSearch("words.json")
            box.changed(LINK)
            advanceUntilIdle()
            assertEquals(PasteBox.Panel.None, box.panel.value)
            assertTrue(box.state.value is PasteBox.State.Made)
            assertEquals(listOf(LINK), pasted)
            assertTrue(asked.isEmpty())
        }

    @Test
    fun aTypedIsrcGetsTheBopThisIsrcRow() =
        runTest {
            val box = songSearch("words.json")
            typeQuickly("USUG11904206", box)
            assertEquals(PasteBox.Panel.LinkRow("USUG11904206", isrc = true), box.panel.value)
        }

    @Test
    fun wordsTheWorkerReadsAsALinkOrAnIsrcGetItsRow() =
        runTest {
            val link = songSearch("link.json")
            typeQuickly("deezer.com/track/908604612", link)
            assertEquals(PasteBox.Panel.LinkRow("deezer.com/track/908604612", isrc = false), link.panel.value)
            val isrc = songSearch("isrc.json")
            typeQuickly("isrc usug", isrc)
            assertEquals(PasteBox.Panel.LinkRow("isrc usug", isrc = true), isrc.panel.value)
        }

    @Test
    fun returnOnTheBopThisLinkRowsWordsBopsThem() =
        runTest {
            val box = songSearch("link.json")
            typeQuickly("deezer.com/track/908604612", box)
            box.submit()
            advanceUntilIdle()
            assertEquals(listOf("deezer.com/track/908604612"), pasted)
            assertTrue(box.state.value is PasteBox.State.Made)
        }

    @Test
    fun returnOnAnEmptyBoxOrTooFewLettersSaysWhatTheBoxNeedsAndSendsNothing() =
        runTest {
            val box = songSearch("words.json")
            box.submit()
            assertEquals(PasteBox.Panel.Note(PasteBox.Note.EmptyBox), box.panel.value)
            box.changed("   ")
            box.submit()
            assertEquals(PasteBox.Panel.Note(PasteBox.Note.EmptyBox), box.panel.value)
            typeQuickly("bl", box)
            box.submit()
            advanceUntilIdle()
            assertEquals(PasteBox.Panel.Note(PasteBox.Note.KeepTyping), box.panel.value)
            assertTrue(asked.isEmpty())
            assertTrue(pasted.isEmpty())
        }

    @Test
    fun returnOnWordsSaysTheyAreBeingFoundAndNeverPastesThem() =
        runTest {
            val box = songSearch("words.json")
            box.changed("blinding")
            box.submit()
            assertEquals(PasteBox.Panel.Note(PasteBox.Note.Finding), box.panel.value)
            advanceUntilIdle()
            assertEquals(5, box.songs().size)
            box.submit()
            advanceUntilIdle()
            assertEquals(listOf("blinding"), asked)
            assertTrue(pasted.isEmpty())
        }

    @Test
    fun returnWhileTheWordsAreBeingAskedForWaitsForThatAnswer() =
        runTest {
            val box = songSearch("words.json")
            box.changed("blinding")
            box.submit()
            advanceUntilIdle()
            assertEquals(listOf("blinding"), asked)
            assertEquals(5, box.songs().size)
        }

    @Test
    fun aRefusedSongSearchSaysWhy() =
        runTest {
            val box = songSearch("visitor-limit.json")
            typeQuickly("blinding", box)
            assertEquals(PasteBox.Panel.Note(PasteBox.Note.Refused(Refusal(code = "songSearchLimit", canRetry = true))), box.panel.value)
        }

    @Test
    fun theSuggestionsGoOnceTheBoxHoldsTooFewLetters() =
        runTest {
            val box = songSearch("words.json")
            typeSlowly("bli", box)
            box.changed("bl")
            assertEquals(PasteBox.Panel.None, box.panel.value)
        }

    @Test
    fun deletingBackToWordsAlreadyAnsweredStopsAskingForTheLongerOnes() =
        runTest {
            val words = suggestions("words.json")
            val box =
                PasteBox(
                    this,
                    makeBop = { PasteOutcome.Refused(Refusal.noConnection) },
                    liveBop = { _, _ -> emptyFlow() },
                    suggest = { text ->
                        asked += text
                        if (text == "blindi") {
                            delay(5.seconds)
                            SuggestionsOutcome.Songs(emptyList())
                        } else {
                            words
                        }
                    },
                )
            typeSlowly("blind", box)
            box.changed("blindi")
            advanceTimeBy(PAUSE + 1.milliseconds)
            runCurrent()
            assertEquals("blindi", asked.last())
            box.changed("blind")
            advanceUntilIdle()
            assertEquals(5, box.songs().size)
        }

    /** `../libs/paste/cases/suggestions.json`: added white space asks nothing and keeps what shows. */
    @Test
    fun whiteSpaceAddedBeforeTheAnswerAsksNothingAndKeepsTheFindingNote() =
        runTest {
            val answer = CompletableDeferred<SuggestionsOutcome>()
            val box =
                PasteBox(
                    this,
                    makeBop = { newSong },
                    liveBop = { _, _ -> emptyFlow() },
                    suggest = { words ->
                        asked += words
                        answer.await()
                    },
                )
            box.changed("blinding")
            box.submit()
            runCurrent()
            box.changed("blinding ")
            advanceUntilIdle()
            assertEquals(PasteBox.Panel.Note(PasteBox.Note.Finding), box.panel.value)
            assertEquals(listOf("blinding"), asked)
            answer.complete(suggestions("words.json"))
            advanceUntilIdle()
            assertEquals(5, box.songs().size)
            assertEquals(listOf("blinding"), asked)
        }

    /** Typing a space is typing: until the words are sent, the pause starts again. */
    @Test
    fun whiteSpaceTypedDuringThePauseStartsThePauseAgain() =
        runTest {
            val box = songSearch("words.json")
            for (text in listOf("never", "never ", "never", "never g")) {
                box.changed(text)
                advanceTimeBy(PAUSE * 2 / 3)
                runCurrent()
                assertEquals("after \"$text\"", emptyList<String>(), asked)
            }
            advanceUntilIdle()
            assertEquals(listOf("never g"), asked)
            box.changed("never gonna")
            advanceTimeBy(PAUSE * 2 / 3)
            box.changed("never gonna ")
            advanceUntilIdle()
            assertEquals(listOf("never g", "never gonna"), asked)
        }

    @Test
    fun backFromTheBopPageNoSuggestionsShow() =
        runTest {
            val box = songSearch("words.json")
            typeSlowly("blinding", box)
            box.pick(box.songs()[0].link)
            advanceUntilIdle()
            box.leftBopPage()
            assertEquals(PasteBox.Panel.None, box.panel.value)
            assertEquals(PasteBox.State.Ready, box.state.value)
        }

    /**
     * The Suggestions' rule cases, step by step. Songs are the saved answer for words, none found its own; a refusal of a
     * pick's wait is a Tidal link's. Typed text arrives in one edit, or, for a link that must arrive typed, a letter at a
     * time after deleting back to what it shares with the box.
     */
    @Test
    fun theSuggestionsFollowTheirRuleCases() {
        val cases = RuleCases.android("paste/cases/suggestions.json")
        assertTrue(cases.size > 15)
        for (case in cases) followsTheSuggestionsCase(case)
    }

    private fun followsTheSuggestionsCase(case: JsonObject) =
        runTest {
            val askedFor = mutableListOf<String>()
            val answered = mutableListOf<CompletableDeferred<SuggestionsOutcome>>()
            val bops = mutableListOf<CompletableDeferred<PasteOutcome>>()
            val box =
                PasteBox(
                    this,
                    makeBop = { CompletableDeferred<PasteOutcome>().also { bops += it }.await() },
                    liveBop = { _, _ -> emptyFlow() },
                    suggest = { words ->
                        askedFor += words
                        CompletableDeferred<SuggestionsOutcome>().also { answered += it }.await()
                    },
                )
            val steps = case.getValue("then").jsonArray.map { it.jsonObject }
            for (step in steps) {
                when (val comes = step.getValue("comes").jsonPrimitive.content) {
                    "typed" -> type(step.getValue("text").jsonPrimitive.content, box)
                    "pasted" -> box.changed(step.getValue("text").jsonPrimitive.content)
                    "the pause" -> advanceTimeBy(PAUSE + 1.milliseconds)
                    "songs" -> answered.last().complete(suggestions("words.json"))
                    "no songs" -> answered.last().complete(suggestions("none-found.json"))
                    "no answer" -> answered.last().complete(SuggestionsOutcome.Refused(Refusal.noConnection))
                    "a pick" ->
                        when (val shown = box.panel.value) {
                            is PasteBox.Panel.Songs -> box.pick(shown.songs.first())
                            is PasteBox.Panel.LinkRow -> box.pick(shown.link)
                            else -> error("nothing to pick: $shown")
                        }
                    "a refusal" -> bops.last().complete(Answers.paste("paste/answers/saved/v1/bops/not-a-source-music-app.json"))
                    "Enter" -> box.submit()
                    "the clear button" -> box.clear()
                    else -> error("no step $comes")
                }
                runCurrent()
            }
            val shows =
                when (val panel = box.panel.value) {
                    PasteBox.Panel.None -> "nothing"
                    is PasteBox.Panel.Songs -> "songs"
                    is PasteBox.Panel.LinkRow -> if (panel.isrc) "isrc row" else "link row"
                    is PasteBox.Panel.Note ->
                        when (panel.note) {
                            PasteBox.Note.Finding -> "songSearchFinding"
                            PasteBox.Note.NoneFound -> "songSearchNone"
                            PasteBox.Note.KeepTyping -> "songSearchShort"
                            PasteBox.Note.EmptyBox -> "songSearchEmpty"
                            is PasteBox.Note.Refused -> "the reason"
                        }
                }
            val actual =
                JsonObject(
                    mapOf(
                        "shows" to JsonPrimitive(shows),
                        "note" to (if (box.state.value is PasteBox.State.Refused) JsonPrimitive("the reason") else JsonNull),
                        "box" to JsonPrimitive(box.text),
                        "asked" to JsonArray(askedFor.map(::JsonPrimitive)),
                    ),
                )
            assertEquals(steps.joinToString { it.toString() }, JsonObject(case - setOf("builds", "then")), actual)
            // Nothing left asking, so the test's clock can end.
            box.back()
            box.clear()
            (answered + bops).forEach { it.cancel() }
        }

    /** `text` typed into the box: in one edit where that arrives typed or holds no link; else a letter at a time. */
    private fun type(text: String, into: PasteBox) {
        if (!PasteBoxRules.arrivedPasted(into.text, text) || PasteBoxRules.onArrival(text, pasted = false) == PasteBoxRules.OnArrival.NoRow) {
            into.changed(text)
            return
        }
        val kept = into.text.commonPrefixWith(text)
        while (into.text.length > kept.length) into.changed(into.text.dropLast(1))
        for (end in kept.length + 1..text.length) into.changed(text.take(end))
    }
}
