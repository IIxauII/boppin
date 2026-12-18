package de.boppin

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject

data class Suggestion(
    val link: String,
    val title: String,
    val artist: String,
    val album: String?,
    val cover: String?
)

sealed interface SuggestionsOutcome {
    data class Songs(val songs: List<Suggestion>) : SuggestionsOutcome

    /** Such as a bare host and path, which only the Worker can tell from words. */
    data object Link : SuggestionsOutcome

    data object Isrc : SuggestionsOutcome

    data class Refused(val refusal: Refusal) : SuggestionsOutcome
}

internal fun suggestionsOutcome(body: String): SuggestionsOutcome {
    val answer = jsonObject(body) ?: return SuggestionsOutcome.Refused(Refusal.notBoppinsAnswer)
    val kind = answer.text("kind")
    val songs = (answer["songs"] as? JsonArray)?.let(::suggestions)
    return when {
        kind == null || songs == null -> SuggestionsOutcome.Refused(refusalIn(answer) ?: Refusal.notBoppinsAnswer)

        kind == "link" -> SuggestionsOutcome.Link

        kind == "isrc" -> SuggestionsOutcome.Isrc

        // Also a kind a newer Worker adds.
        else -> SuggestionsOutcome.Songs(songs)
    }
}

private fun suggestions(json: JsonArray): List<Suggestion>? =
    json.map { (it as? JsonObject)?.let(::suggestion) ?: return null }

private fun suggestion(json: JsonObject): Suggestion? = Suggestion(
    link = json.text("link") ?: return null,
    title = json.text("title") ?: return null,
    artist = json.text("artist") ?: return null,
    album = (json.nullableText("album") ?: return null).text,
    cover = (json.nullableText("cover") ?: return null).text
)
