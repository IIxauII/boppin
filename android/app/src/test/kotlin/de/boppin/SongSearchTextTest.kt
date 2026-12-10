package de.boppin

import android.content.res.Configuration
import android.content.res.Resources
import android.os.LocaleList
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import java.util.Locale

// The expected lines are boppin.de's notes under its Paste box (`suggestionsData` in ../website/src/suggestions.ts).
@RunWith(RobolectricTestRunner::class)
class SongSearchTextTest {
    private val english = resources("en-US")
    private val german = resources("de-DE")

    private fun resources(language: String): Resources {
        val app = RuntimeEnvironment.getApplication()
        val configuration = Configuration(app.resources.configuration)
        configuration.setLocales(LocaleList(Locale.forLanguageTag(language)))
        return app.createConfigurationContext(configuration).resources
    }

    private fun assertSays(note: PasteBox.Note, englishLine: String, germanLine: String) {
        assertEquals(englishLine, Texts.says(note, english))
        assertEquals(germanLine, Texts.says(note, german))
    }

    @Test
    fun theSongSearchNotesSayWhatBoppinDesSay() {
        assertSays(PasteBox.Note.Finding, "Finding songs", "Songs werden gesucht")
        assertSays(PasteBox.Note.NoneFound, "No song found. Try other words, or paste a link.", "Kein Song gefunden. Versuch es mit anderen Wörtern oder füg einen Link ein.")
        assertSays(PasteBox.Note.KeepTyping, "Keep typing: a song search needs 3 letters.", "Schreib weiter: Eine Songsuche braucht mindestens 3 Buchstaben.")
        assertSays(PasteBox.Note.EmptyBox, "Paste a song link, or search for a song.", "Füg einen Songlink ein oder such nach einem Song.")
    }

    @Test
    fun aRefusedSongSearchSaysItsRefusal() {
        val down = (Answers.serving(Answers.response("paste/answers/saved/v1/suggestions/song-search-down.json")) { api, _ -> api.suggestions("blinding") } as SuggestionsOutcome.Refused).refusal
        assertSays(
            PasteBox.Note.Refused(down),
            "Song search isn't working right now. Try again in a minute, or paste a link.",
            "Die Songsuche geht gerade nicht. Versuch es in einer Minute noch mal oder füg einen Link ein.",
        )
        val limit = (Answers.serving(Answers.response("paste/answers/saved/v1/suggestions/visitor-limit.json")) { api, _ -> api.suggestions("blinding") } as SuggestionsOutcome.Refused).refusal
        assertSays(
            PasteBox.Note.Refused(limit),
            "Hold your horses. Try again in a minute, or paste a link.",
            "Nicht so schnell. Versuch es in einer Minute noch mal oder füg einen Link ein.",
        )
    }

    @Test
    fun aSongSearchTheWorkerRefusedForTooFewLettersSaysKeepTyping() {
        val short = (Answers.serving(Answers.response("paste/answers/saved/v1/suggestions/too-few-letters.json")) { api, _ -> api.suggestions("bl") } as SuggestionsOutcome.Refused).refusal
        assertEquals("Keep typing: a song search needs 3 letters.", Texts.says(PasteBox.Note.Refused(short), english))
    }

    @Test
    fun theRowsForALinkOrAnIsrcAndTheListSayWhatBoppinDesSay() {
        assertEquals("Bop this link", english.getString(R.string.songSearchLinkRow))
        assertEquals("Bop this ISRC", english.getString(R.string.songSearchIsrcRow))
        assertEquals("Diesen Link boppen", german.getString(R.string.songSearchLinkRow))
        assertEquals("Songs", english.getString(R.string.songSearchListLabel))
    }
}
