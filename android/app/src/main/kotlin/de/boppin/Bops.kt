package de.boppin

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.intOrNull

/** A bop as `POST /api/v1/bops` answers it: everything its Bop page shows (`../libs/bop/answers/README.md`). */
data class Bop(
    val id: String,
    /** The Receiver's address, never with the website's `?made=1`: what Copy and Share pass on. */
    val shortLink: String,
    val title: String,
    val artist: String,
    val album: String?,
    val cover: String?,
    /** How many of `musicApps` come before More apps. */
    val shown: Int,
    /** In the Worker's order for the request's country. */
    val musicApps: List<MusicAppLink>,
)

/** A music app's link on a bop. `id` is text, not a closed list, so a music app a newer Worker adds still shows. */
data class MusicAppLink(
    val id: String,
    val name: String,
    val url: String,
    /** A Real link, not a Search link. */
    val real: Boolean,
)

/**
 * Why a paste ended in no bop: a code the boppin app picks its text by, the values that text needs, and whether
 * trying again can help. Unknown codes are kept as they come (`Texts.says`).
 */
data class Refusal(
    val code: String,
    val values: Map<String, String> = emptyMap(),
    val canRetry: Boolean,
    /** What the Paste box says to paste instead, after the refusal's own text; null when that says enough. */
    val pasteInstead: PasteInstead? = null,
) {
    data class PasteInstead(
        /** `songLink` or `songLinkOrSong`. */
        val kind: String,
        /** In the Worker's order. */
        val musicApps: List<SourceMusicApp>,
    )

    data class SourceMusicApp(val id: String, val name: String)

    companion object {
        /** The Worker didn't answer at all: no connection, or the request timed out. */
        val noConnection = Refusal(code = "noConnection", canRetry = true)

        /** An answer that isn't boppin's JSON, such as a bot challenge's page, counts as a music app not answering (#53). */
        val notBoppinsAnswer = Refusal(code = "musicAppNotAnswering", canRetry = true)
    }
}

sealed interface PasteOutcome {
    /** `looking` is true while a look for the bop runs. */
    data class Made(val bop: Bop, val looking: Boolean) : PasteOutcome

    data class Refused(val refusal: Refusal) : PasteOutcome
}

/**
 * What `POST /api/v1/bops` answered, by the body alone, not the status: a proxy's 200 can be a challenge page, and
 * every Refusal says what it is. Fields the boppin app doesn't know are passed by.
 */
internal fun pasteOutcome(body: String): PasteOutcome {
    val answer = jsonObject(body) ?: return PasteOutcome.Refused(Refusal.notBoppinsAnswer)
    val bop = (answer["bop"] as? JsonObject)?.let(::bop)
    val looking = answer.boolean("looking")
    if (bop != null && looking != null) return PasteOutcome.Made(bop, looking)
    return PasteOutcome.Refused(refusalIn(answer) ?: Refusal.notBoppinsAnswer)
}

internal fun jsonObject(body: String): JsonObject? =
    try {
        Json.parseToJsonElement(body) as? JsonObject
    } catch (_: IllegalArgumentException) {
        null
    }

private fun bop(json: JsonObject): Bop? {
    val musicApps = (json["musicApps"] as? JsonArray)?.map { (it as? JsonObject)?.let(::musicAppLink) ?: return null } ?: return null
    return Bop(
        id = json.text("id") ?: return null,
        shortLink = json.text("shortLink") ?: return null,
        title = json.text("title") ?: return null,
        artist = json.text("artist") ?: return null,
        album = (json.nullableText("album") ?: return null).text,
        cover = (json.nullableText("cover") ?: return null).text,
        shown = (json["shown"] as? JsonPrimitive)?.takeUnless { it.isString }?.intOrNull ?: return null,
        musicApps = musicApps,
    )
}

private fun musicAppLink(json: JsonObject): MusicAppLink? =
    MusicAppLink(
        id = json.text("id") ?: return null,
        name = json.text("name") ?: return null,
        url = json.text("url") ?: return null,
        real = json.boolean("real") ?: return null,
    )

/** `{ "refusal": { "code", "values", "canRetry", "pasteInstead" } }` (`../libs/paste/answers/README.md`). */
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
        // A value that isn't text, which a newer Worker might send, is dropped rather than failing the refusal: a
        // known code's text then misses it and says the generic text.
        values = values.keys.mapNotNull { name -> values.text(name)?.let { name to it } }.toMap(),
        canRetry = json.boolean("canRetry") ?: return null,
        pasteInstead = pasteInstead,
    )
}

private fun pasteInstead(json: JsonObject): Refusal.PasteInstead? {
    val musicApps = (json["musicApps"] as? JsonArray)?.map { app ->
        val music = app as? JsonObject ?: return null
        Refusal.SourceMusicApp(id = music.text("id") ?: return null, name = music.text("name") ?: return null)
    } ?: return null
    return Refusal.PasteInstead(kind = json.text("kind") ?: return null, musicApps = musicApps)
}

internal fun JsonObject.text(key: String): String? = (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.content

private fun JsonObject.boolean(key: String): Boolean? = (this[key] as? JsonPrimitive)?.takeUnless { it.isString }?.booleanOrNull

internal class NullableText(val text: String?)

/** The text at `key`, null inside when it is null or left out; null itself when it is anything else, not boppin's. */
internal fun JsonObject.nullableText(key: String): NullableText? =
    when (val value = this[key]) {
        null, JsonNull -> NullableText(null)
        is JsonPrimitive -> if (value.isString) NullableText(value.content) else null
        else -> null
    }
