package de.boppin

import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds

private const val NEW_SONG = "bop/answers/saved/v1/bops/new-song.json"
private const val LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"

/** boppin.de's pause after the last letter typed, before the words are asked for. */
private val PAUSE = 300.milliseconds

private fun suggestions(file: String): SuggestionsOutcome =
    Answers.serving(Answers.response("paste/answers/saved/v1/suggestions/$file")) { api, _ -> api.suggestions("words") }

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
            liveBop = { emptyFlow() },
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
            val old = now
            now += letter
            into.changed(old, now)
            advanceTimeBy(PAUSE + 1.milliseconds)
            runCurrent()
        }
        return now
    }

    /** Types `text` a letter at a time, faster than the pause. */
    private fun TestScope.typeQuickly(text: String, into: PasteBox): String {
        var now = ""
        for (letter in text) {
            val old = now
            now += letter
            into.changed(old, now)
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
            box.changed("", "blinding lights")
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
            box.changed("", LINK)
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
            val typed = typeQuickly("deezer.com/track/908604612", box)
            box.submit(typed)
            advanceUntilIdle()
            assertEquals(listOf("deezer.com/track/908604612"), pasted)
            assertTrue(box.state.value is PasteBox.State.Made)
        }

    @Test
    fun returnOnAnEmptyBoxOrTooFewLettersSaysWhatTheBoxNeedsAndSendsNothing() =
        runTest {
            val box = songSearch("words.json")
            box.submit("")
            assertEquals(PasteBox.Panel.Note(PasteBox.Note.EmptyBox), box.panel.value)
            box.submit("   ")
            assertEquals(PasteBox.Panel.Note(PasteBox.Note.EmptyBox), box.panel.value)
            val typed = typeQuickly("bl", box)
            box.submit(typed)
            advanceUntilIdle()
            assertEquals(PasteBox.Panel.Note(PasteBox.Note.KeepTyping), box.panel.value)
            assertTrue(asked.isEmpty())
            assertTrue(pasted.isEmpty())
        }

    @Test
    fun returnOnWordsAsksForThemAtOnceAndNeverPastesThem() =
        runTest {
            val box = songSearch("words.json")
            box.submit("blinding")
            assertEquals(PasteBox.Panel.Note(PasteBox.Note.Finding), box.panel.value)
            runCurrent()
            assertEquals(5, box.songs().size)
            box.submit("blinding")
            advanceUntilIdle()
            assertEquals(listOf("blinding"), asked)
            assertTrue(pasted.isEmpty())
        }

    @Test
    fun returnWhileTheWordsAreBeingAskedForWaitsForThatAnswer() =
        runTest {
            val box = songSearch("words.json")
            box.changed("", "blinding")
            box.submit("blinding")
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
            box.changed("bli", "bl")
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
                    liveBop = { emptyFlow() },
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
            val typed = typeSlowly("blind", box)
            box.changed(typed, "blindi")
            advanceTimeBy(PAUSE + 1.milliseconds)
            runCurrent()
            assertEquals("blindi", asked.last())
            box.changed("blindi", "blind")
            advanceUntilIdle()
            assertEquals(5, box.songs().size)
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
}
