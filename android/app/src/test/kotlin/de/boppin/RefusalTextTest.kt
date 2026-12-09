package de.boppin

import android.content.res.Configuration
import android.content.res.Resources
import android.os.LocaleList
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import java.util.Locale

// The expected lines are the Worker's own for boppin.de (`refusalText` in ../worker/src/refusal-text.ts), for the
// same refusals, so the app and the site say the same.
@RunWith(RobolectricTestRunner::class)
class RefusalTextTest {
    private val english = resources("en-US")
    private val german = resources("de-DE")

    private fun resources(language: String): Resources {
        val app = RuntimeEnvironment.getApplication()
        val configuration = Configuration(app.resources.configuration)
        configuration.setLocales(LocaleList(Locale.forLanguageTag(language)))
        return app.createConfigurationContext(configuration).resources
    }

    @Test
    fun aRefusalSaysItsTextWithItsValuesThenWhatToPasteInstead() {
        val refusal = Answers.refusal("paste/answers/saved/v1/bops/not-a-source-music-app.json")
        assertEquals(
            "Tidal links can't be converted yet. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.",
            Texts.says(refusal, english),
        )
        assertEquals(
            "Links von Tidal lassen sich noch nicht umwandeln. Füg einen Songlink von Spotify, Apple Music, Deezer, Audiomack, QQ Music oder Bandcamp ein.",
            Texts.says(refusal, german),
        )
    }

    @Test
    fun anEmptyPasteBoxSaysToPasteASongLinkOrSearch() {
        val refusal = Answers.refusal("paste/answers/saved/v1/bops/empty-paste-box.json")
        assertEquals(
            "Nothing to convert yet. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link, or search for a song.",
            Texts.says(refusal, english),
        )
        assertEquals(
            "Noch nichts zum Umwandeln. Füg einen Songlink von Spotify, Apple Music, Deezer, Audiomack, QQ Music oder Bandcamp ein oder such nach einem Song.",
            Texts.says(refusal, german),
        )
    }

    @Test
    fun anIsrcNotFoundNamesTheIsrc() {
        val refusal = Answers.refusal("paste/answers/saved/v1/bops/isrc-not-found.json")
        assertEquals(
            "boppin couldn't find a song with the ISRC USXXX2600001. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.",
            Texts.says(refusal, english),
        )
    }

    @Test
    fun aHintThatStartsWithAVowelTakesAnInEnglish() {
        val apple = Refusal.SourceMusicApp("apple", "Apple Music")
        val one = Refusal(code = "notALink", canRetry = false, pasteInstead = Refusal.PasteInstead("songLink", listOf(apple)))
        assertEquals("That doesn't look like a link. Paste an Apple Music song link.", Texts.says(one, english))
        assertEquals("Das sieht nicht nach einem Link aus. Füg einen Songlink von Apple Music ein.", Texts.says(one, german))
        val two = Refusal(
            code = "emptyPasteBox",
            canRetry = false,
            pasteInstead = Refusal.PasteInstead("songLinkOrSong", listOf(apple, Refusal.SourceMusicApp("spotify", "Spotify"))),
        )
        assertEquals("Nothing to convert yet. Paste an Apple Music or Spotify song link, or search for a song.", Texts.says(two, english))
        assertEquals(
            "Noch nichts zum Umwandeln. Füg einen Songlink von Apple Music oder Spotify ein oder such nach einem Song.",
            Texts.says(two, german),
        )
    }

    @Test
    fun aRefusalWithoutAHintSaysItsTextAlone() {
        val refusal = Answers.refusal("paste/answers/saved/v1/bops/music-app-not-answering.json")
        assertEquals("A music service isn't answering right now. Try again in a minute.", Texts.says(refusal, english))
    }

    @Test
    fun everySavedRefusalHasItsOwnText() {
        val generic = Texts.says(Refusal(code = "aCodeNoAppKnows", canRetry = false), english)
        for (file in Answers.files("paste/answers/saved/v1/bops")) {
            val refusal = Answers.refusal(file)
            for (resources in listOf(english, german)) {
                val said = Texts.says(refusal, resources)
                assertNotEquals("$file says the generic text", generic, said)
                assertFalse("$file says $said", said.contains("%"))
                assertFalse("$file says its code", said.contains(refusal.code))
            }
        }
    }

    @Test
    fun aCodeNoBoppinAppKnowsSaysTheOneGenericTextWithoutAHint() {
        val refusal = Answers.refusal("paste/answers/by-hand/v1/unknown-code.json")
        assertEquals("boppin can't answer that. Updating boppin may help.", Texts.says(refusal, english))
        assertEquals("Darauf kann boppin nicht antworten. Ein Update von boppin hilft vielleicht.", Texts.says(refusal, german))
    }

    @Test
    fun aKnownCodeMissingAValueItsTextNeedsSaysTheGenericText() {
        val refusal = Refusal(code = "notASourceMusicApp", canRetry = false)
        assertEquals("boppin can't answer that. Updating boppin may help.", Texts.says(refusal, english))
    }

    @Test
    fun updateBoppinSaysSo() {
        val refusal = Answers.refusal("paste/answers/by-hand/v1/app-too-old.json")
        assertEquals("This version of boppin no longer works. Update boppin to keep using it.", Texts.says(refusal, english))
    }

    @Test
    fun noConnectionSaysToCheckTheConnection() {
        assertEquals("No connection. Check that you're online, then try again.", Texts.says(Refusal.noConnection, english))
        assertEquals("Keine Verbindung. Prüf, ob du online bist, und versuch es noch mal.", Texts.says(Refusal.noConnection, german))
    }
}
