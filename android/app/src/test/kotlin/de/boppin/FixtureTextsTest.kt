package de.boppin

import android.content.res.Configuration
import android.os.LocaleList
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import java.util.Locale

@RunWith(RobolectricTestRunner::class)
class FixtureTextsTest {
    private val app = RuntimeEnvironment.getApplication()

    private fun texts(language: String) =
        app.createConfigurationContext(Configuration(app.resources.configuration).apply { setLocales(LocaleList(Locale.forLanguageTag(language))) })

    @Test
    fun englishReadsBackAsWritten() {
        val texts = texts("en-US")
        assertEquals("Home", texts.getString(R.string.home))
        assertEquals("Hello, Ann! \"Song\" is on Deezer.", texts.getString(R.string.greeting, "Deezer", "Ann", "Song"))
        assertEquals("@Ann's picks <3 & \\ more", texts.getString(R.string.mention, "Ann"))
        assertEquals(" Two  spaces\nand a line ", texts.getString(R.string.spaced))
    }

    @Test
    fun germanReadsBackAsWritten() {
        val texts = texts("de-DE")
        assertEquals("Startseite", texts.getString(R.string.home))
        assertEquals("Hallo, Ann! „Song“ gibt es bei Deezer.", texts.getString(R.string.greeting, "Deezer", "Ann", "Song"))
        assertEquals("@Anns Auswahl <3 & \\ mehr", texts.getString(R.string.mention, "Ann"))
        assertEquals("?Zwei  Leerzeichen\nund eine Zeile", texts.getString(R.string.spaced))
    }
}
