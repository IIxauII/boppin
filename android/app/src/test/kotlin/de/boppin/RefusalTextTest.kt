package de.boppin

import android.content.res.Configuration
import android.content.res.Resources
import android.os.LocaleList
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import java.util.Locale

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

    /**
     * The rule cases for what a refusal says, the Worker's own sentences for boppin.de among them: under the Paste box
     * with what to paste instead, on the Share card without it.
     */
    @Test
    fun aRefusalSaysWhatTheRefusalSentenceRuleCasesSay() {
        val cases =
            Answers.file("paste/cases/refusal-sentences.json").getValue("cases").jsonArray
                .map { it.jsonObject }
                .filter { case -> case.getValue("builds").jsonArray.any { it.jsonPrimitive.content == "android" } }
        assertTrue(cases.size > 20)
        val withHint = mapOf("the Paste box" to true, "the Share card" to false)
        for (case in cases) {
            val code = case.getValue("code").jsonPrimitive.content
            val on = case.getValue("on").jsonPrimitive.content
            val pasteInstead =
                (case.getValue("pasteInstead") as? JsonObject)?.let { hint ->
                    Refusal.PasteInstead(
                        kind = hint.getValue("kind").jsonPrimitive.content,
                        musicApps =
                            hint.getValue("musicApps").jsonArray.map { it.jsonObject }.map {
                                Refusal.SourceMusicApp(it.getValue("id").jsonPrimitive.content, it.getValue("name").jsonPrimitive.content)
                            },
                    )
                }
            val refusal =
                Refusal(
                    code = code,
                    values = case.getValue("values").jsonObject.mapValues { it.value.jsonPrimitive.content },
                    canRetry = false,
                    pasteInstead = pasteInstead,
                )
            val hint = withHint.getValue(on)
            assertEquals("$code on $on", case.getValue("en").jsonPrimitive.content, Texts.says(refusal, english, withHint = hint))
            assertEquals("$code on $on", case.getValue("de").jsonPrimitive.content, Texts.says(refusal, german, withHint = hint))
        }
    }

    /**
     * pasteTooLong's saved answer is the one an installed boppin app may still read: this one never sends a longer
     * paste, so it has no text for it.
     */
    @Test
    fun everySavedRefusalButPasteTooLongHasItsOwnText() {
        for (file in Answers.files("paste/answers/saved/v1/bops")) {
            val refusal = Answers.refusal(file)
            for (resources in listOf(english, german)) {
                val said = Texts.says(refusal, resources)
                val generic = Texts.says(Refusal(code = "aCodeNoAppKnows", canRetry = false), resources)
                if (refusal.code == "pasteTooLong") {
                    assertEquals("$file says $said", generic, said)
                    continue
                }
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
