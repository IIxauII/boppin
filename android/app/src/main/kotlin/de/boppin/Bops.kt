package de.boppin

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

data class Bop(
    val id: String,
    val shortLink: String,
    val title: String,
    val artist: String,
    val album: String?,
    val cover: String?,
    val shown: Int,
    val musicApps: List<MusicAppLink>
)

/** `id` is text, not a closed list, so a music app a newer Worker adds still shows. */
data class MusicAppLink(
    val id: String,
    val name: String,
    val url: String,
    val real: Boolean
)

data class Refusal(
    val code: String,
    val values: Map<String, String> = emptyMap(),
    val canRetry: Boolean,
    val pasteInstead: PasteInstead? = null
) {
    data class PasteInstead(
        val kind: String,
        val musicApps: List<SourceMusicApp>
    )

    data class SourceMusicApp(val id: String, val name: String)

    companion object {
        val noConnection = Refusal(code = "noConnection", canRetry = true)

        val musicAppNotAnswering = Refusal(code = "musicAppNotAnswering", canRetry = true)

        val notBoppinsAnswer = musicAppNotAnswering
    }
}

sealed interface PasteOutcome {
    data class Made(val bop: Bop, val looking: Boolean) : PasteOutcome

    data class Refused(val refusal: Refusal) : PasteOutcome
}

/** Read by the body alone, not the status: a proxy's 200 can be a challenge page. */
internal fun pasteOutcome(body: String): PasteOutcome {
    val answer = jsonObject(body) ?: return PasteOutcome.Refused(Refusal.notBoppinsAnswer)
    val bop = (answer["bop"] as? JsonObject)?.let(::bop)
    val looking = answer.boolean("looking")
    if (bop != null && looking != null) return PasteOutcome.Made(bop, looking)
    return PasteOutcome.Refused(refusalIn(answer) ?: Refusal.notBoppinsAnswer)
}

/** Only a link or cover that doesn't read is left out, or one music app's change would hide the song. */
private fun bop(json: JsonObject): Bop? {
    val musicApps =
        (json["musicApps"] as? JsonArray)?.mapNotNull { (it as? JsonObject)?.let(::musicAppLink) } ?: return null
    return Bop(
        id = json.text("id") ?: return null,
        shortLink = json.text("shortLink") ?: return null,
        title = json.text("title") ?: return null,
        artist = json.text("artist") ?: return null,
        album = (json.nullableText("album") ?: return null).text,
        cover = json.text("cover"),
        shown = (json["shown"] as? JsonPrimitive)?.takeUnless { it.isString }?.intOrNull ?: return null,
        musicApps = musicApps
    )
}

private fun musicAppLink(json: JsonObject): MusicAppLink? = MusicAppLink(
    id = json.text("id") ?: return null,
    name = json.text("name") ?: return null,
    url = json.text("url") ?: return null,
    real = json.boolean("real") ?: return null
)

internal fun refusalIn(answer: JsonObject): Refusal? {
    val json = answer["refusal"] as? JsonObject ?: return null
    val values = json["values"] as? JsonObject ?: return null
    val pasteInstead = when (val hint = json["pasteInstead"]) {
        null, JsonNull -> null
        is JsonObject -> pasteInstead(hint) ?: return null
        else -> return null
    }
    return Refusal(
        code = json.text("code") ?: return null,
        // A newer Worker might send a value that isn't text: without it the refusal still says the generic text.
        values = values.keys.mapNotNull { name -> values.text(name)?.let { name to it } }.toMap(),
        canRetry = json.boolean("canRetry") ?: return null,
        pasteInstead = pasteInstead
    )
}

private fun pasteInstead(json: JsonObject): Refusal.PasteInstead? {
    val musicApps = (json["musicApps"] as? JsonArray)?.map { app ->
        val music = app as? JsonObject ?: return null
        Refusal.SourceMusicApp(id = music.text("id") ?: return null, name = music.text("name") ?: return null)
    } ?: return null
    return Refusal.PasteInstead(kind = json.text("kind") ?: return null, musicApps = musicApps)
}
