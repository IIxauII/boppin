package de.boppin

import android.content.res.Configuration
import android.os.LocaleList
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.xmlpull.v1.XmlPullParser
import java.util.Locale

private const val ENGLISH = "Paste a link or search"
private const val GERMAN = "Link einfügen oder suchen"

@RunWith(RobolectricTestRunner::class)
class TextsTest {
    private val app = RuntimeEnvironment.getApplication()

    /** The Paste box's placeholder on a device set to [language]. */
    private fun placeholder(language: String): String {
        val configuration = Configuration(app.resources.configuration)
        configuration.setLocales(LocaleList(Locale.forLanguageTag(language)))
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

    // The file the manifest's android:localeConfig names, read as it is: Robolectric gives
    // LocaleConfig(app) no locales from the manifest.
    @Test
    fun androidsPerAppLanguageSettingOffersEnglishAndGerman() {
        val parser = app.resources.getXml(R.xml.locales_config)
        val languages = mutableListOf<String>()
        while (parser.next() != XmlPullParser.END_DOCUMENT) {
            if (parser.eventType == XmlPullParser.START_TAG && parser.name == "locale") {
                languages += parser.getAttributeValue("http://schemas.android.com/apk/res/android", "name")
            }
        }
        assertEquals(listOf("en", "de"), languages)
    }
}
