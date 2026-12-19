package de.boppin

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

object RuleCases {
    fun android(path: String): List<JsonObject> =
        Answers.file(path).getValue("cases").jsonArray.map { it.jsonObject }.filter { case ->
            case.getValue("builds").jsonArray.any { it.jsonPrimitive.content == "android" }
        }

    fun has(case: JsonObject): String = case.getValue("has").jsonPrimitive.content

    fun answer(case: JsonObject): String = case.getValue("answer").toString()

    fun refusalInItsPlace(case: JsonObject): Refusal =
        Refusal(code = case.getValue("then").jsonPrimitive.content, canRetry = true)

    fun padded(case: JsonObject): String {
        val text = case.getValue("text").jsonPrimitive.content
        return case.getValue("paddedTo").jsonPrimitive.intOrNull?.let { text.padEnd(it, 'x') } ?: text
    }

    fun note(refusal: Refusal): String? = when {
        refusal.isNoAnswer -> null
        refusal.code == Refusal.musicAppNotAnswering.code -> "musicAppNotAnswering"
        else -> "the reason"
    }

    fun told(refusal: Refusal): String = note(refusal) ?: "tryAgain"
}
