package de.boppin

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** The rule cases in `../libs/<subject>/cases/` that name the Android boppin app among their `builds` (root `CLAUDE.md`, "Rule cases"). */
object RuleCases {
    fun android(path: String): List<JsonObject> =
        Answers.file(path).getValue("cases").jsonArray.map { it.jsonObject }.filter { case ->
            case.getValue("builds").jsonArray.any { it.jsonPrimitive.content == "android" }
        }
}
