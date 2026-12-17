package de.boppin

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** The rule cases in `../libs/<subject>/cases/` that name the Android boppin app among their `builds` (root `CLAUDE.md`, "Rule cases"). */
object RuleCases {
    fun android(path: String): List<JsonObject> =
        Answers.file(path).getValue("cases").jsonArray.map { it.jsonObject }.filter { case ->
            case.getValue("builds").jsonArray.any { it.jsonPrimitive.content == "android" }
        }

    /** The text of a case in `longest-paste.json`. */
    fun padded(case: JsonObject): String {
        val text = case.getValue("text").jsonPrimitive.content
        return case.getValue("paddedTo").jsonPrimitive.intOrNull?.let { text.padEnd(it, 'x') } ?: text
    }

    /** `the-wait.json` names the give-up's message, and any other refusal's as "the reason"; no answer has none. */
    fun note(refusal: Refusal): String? =
        when {
            refusal.isNoAnswer -> null
            refusal.code == Refusal.musicAppNotAnswering.code -> "musicAppNotAnswering"
            else -> "the reason"
        }

    /** What a screen reader is told as a wait ends without a bop: the note, or Try again where it shows alone. */
    fun told(refusal: Refusal): String = note(refusal) ?: "tryAgain"
}
