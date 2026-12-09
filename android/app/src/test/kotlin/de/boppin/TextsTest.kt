package de.boppin

import android.app.LocaleConfig
import android.content.res.Configuration
import android.os.LocaleList
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import java.util.Locale

private const val ENGLISH = "Paste a link or search"
private const val GERMAN = "Link einfügen oder suchen"

@RunWith(RobolectricTestRunner::class)
class TextsTest {
    private val app = RuntimeEnvironment.getApplication()

    /** The Paste box's placeholder on a device whose languages are [languages], in its order. */
    private fun placeholder(vararg languages: String): String {
        val configuration = Configuration(app.resources.configuration)
        configuration.setLocales(LocaleList(*languages.map(Locale::forLanguageTag).toTypedArray()))
        return app.createConfigurationContext(configuration).getString(R.string.pasteBoxPlaceholder)
    }

    @Test
    fun aTextIsGermanForAGermanLocale() {
        assertEquals(GERMAN, placeholder("de-DE"))
        assertEquals(GERMAN, placeholder("de-AT"))
    }

    @Test
    fun aTextIsEnglishForAnyOtherLanguage() {
        assertEquals(ENGLISH, placeholder("en-US"))
        assertEquals(ENGLISH, placeholder("fr-FR"))
    }

    @Test
    fun theFirstOfBoppinsLanguagesInTheDevicesOrderWins() {
        assertEquals(GERMAN, placeholder("fr-FR", "de-DE", "en-US"))
        assertEquals(ENGLISH, placeholder("fr-FR", "en-GB", "de-DE"))
    }

    @Test
    fun androidsPerAppLanguageSettingOffersEnglishAndGerman() {
        assertEquals("en,de", LocaleConfig(app).supportedLocales?.toLanguageTags())
    }
}
