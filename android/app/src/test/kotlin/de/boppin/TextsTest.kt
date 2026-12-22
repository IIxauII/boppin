package de.boppin

import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.xmlpull.v1.XmlPullParser

private const val ENGLISH = "Paste a link or search"
private const val GERMAN = "Link einfügen oder suchen"

@RunWith(RobolectricTestRunner::class)
class TextsTest {
    private val app = RuntimeEnvironment.getApplication()

    private fun placeholder(language: String): String = resourcesIn(language).getString(R.string.pasteBoxPlaceholder)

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

    // Robolectric gives LocaleConfig(app) no locales from the manifest, so this reads the file itself.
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
