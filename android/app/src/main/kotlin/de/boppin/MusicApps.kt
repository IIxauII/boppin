package de.boppin

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/** `id` is text, not an enum, so a music app a newer Worker adds still shows. */
data class MusicApp(val id: String, val name: String)

data class MusicApps(val shown: Int, val musicApps: List<MusicApp>)

sealed interface MusicAppsOutcome {
    data class Listed(val musicApps: MusicApps) : MusicAppsOutcome

    data class Refused(val refusal: Refusal) : MusicAppsOutcome
}

internal fun musicAppsOutcome(body: String): MusicAppsOutcome {
    val answer = jsonObject(body) ?: return MusicAppsOutcome.Refused(Refusal.notBoppinsAnswer)
    musicApps(answer)?.let { return MusicAppsOutcome.Listed(it) }
    return MusicAppsOutcome.Refused(refusalIn(answer) ?: Refusal.notBoppinsAnswer)
}

private fun musicApps(answer: JsonObject): MusicApps? {
    val listed = (answer["musicApps"] as? JsonArray)?.map { app ->
        val json = app as? JsonObject ?: return null
        MusicApp(id = json.text("id") ?: return null, name = json.text("name") ?: return null)
    } ?: return null
    val shown = (answer["shown"] as? JsonPrimitive)?.takeUnless { it.isString }?.intOrNull ?: return null
    return MusicApps(shown, listed)
}
