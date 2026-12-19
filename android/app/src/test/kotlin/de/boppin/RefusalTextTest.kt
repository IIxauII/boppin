package de.boppin

import android.content.res.Configuration
import android.content.res.Resources
import android.os.LocaleList
import java.util.Locale
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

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
    fun aRefusalSaysWhatTheRefusalSentenceRuleCasesSay() {
        val cases = RuleCases.android("paste/cases/refusal-sentences.json")
        assertTrue(cases.size > 20)
        val withHint = mapOf("the Paste box" to true, "the Share card" to false)
        for (case in cases) {
            val code = case.getValue("code").jsonPrimitive.content
            val on = case.getValue("on").jsonPrimitive.content
            val outcome = pasteOutcome(JsonObject(mapOf("refusal" to case)).toString())
            val refusal = (outcome as PasteOutcome.Refused).refusal
            val hint = withHint.getValue(on)
            assertEquals(
                "$code on $on",
                case.getValue("en").jsonPrimitive.content,
                Texts.says(refusal, english, withHint = hint)
            )
            assertEquals(
                "$code on $on",
                case.getValue("de").jsonPrimitive.content,
                Texts.says(refusal, german, withHint = hint)
            )
            assertEquals("$code on $on", case.getValue("canRetry").jsonPrimitive.boolean, canTryAgain(on, outcome))
        }
    }

    private fun canTryAgain(on: String, outcome: PasteOutcome): Boolean {
        var canTryAgain = false
        runTest {
            canTryAgain =
                if (on == "the Paste box") {
                    val box = PasteBox(this, makeBop = { outcome }, liveBop = { _, _ -> emptyFlow() })
                    box.pick("a paste")
                    runCurrent()
                    box.canTryAgain
                } else {
                    val entry = ShareEntry(this, makeBop = { outcome }, ownEntries = emptyList())
                    entry.share("a paste")
                    runCurrent()
                    entry.canTryAgain
                }
        }
        return canTryAgain
    }

    /** This app never sends a paste that is too long: pasteTooLong's saved answer is for older installed apps. */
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
        assertEquals(
            "Darauf kann boppin nicht antworten. Ein Update von boppin hilft vielleicht.",
            Texts.says(refusal, german)
        )
    }

    @Test
    fun updateBoppinSaysSo() {
        val refusal = Answers.refusal("paste/answers/by-hand/v1/app-too-old.json")
        assertEquals(
            "This version of boppin no longer works. Update boppin to keep using it.",
            Texts.says(refusal, english)
        )
    }
}
