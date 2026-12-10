package de.boppin

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject

/** A song the Song search found for the words in the Paste box, as `POST /api/v1/suggestions` answers it (`../libs/paste/answers/README.md`). */
data class Suggestion(
    /** The text the boppin app pastes when the Suggestion is picked. */
    val link: String,
    val title: String,
    val artist: String,
    /** Only when another Suggestion has the same title and artist, to tell the two apart. */
    val album: String?,
    val cover: String?,
)

sealed interface SuggestionsOutcome {
    /** Up to five, in the Worker's order; none when none was found. */
    data class Songs(val songs: List<Suggestion>) : SuggestionsOutcome

    /** The Worker read the words as a link, such as a bare host and path only it can tell from words: the box shows "Bop this link" for them. */
    data object Link : SuggestionsOutcome

    /** As `Link`, for an ISRC: "Bop this ISRC". */
    data object Isrc : SuggestionsOutcome

    data class Refused(val refusal: Refusal) : SuggestionsOutcome
}

/** What `POST /api/v1/suggestions` answered, by the body alone, as `pasteOutcome` reads a paste's. */
internal fun suggestionsOutcome(body: String): SuggestionsOutcome {
    val answer = jsonObject(body) ?: return SuggestionsOutcome.Refused(Refusal.notBoppinsAnswer)
    val kind = answer.text("kind")
    val songs = (answer["songs"] as? JsonArray)?.let(::suggestions)
    return when {
        kind == null || songs == null -> SuggestionsOutcome.Refused(refusalIn(answer) ?: Refusal.notBoppinsAnswer)
        kind == "link" -> SuggestionsOutcome.Link
        kind == "isrc" -> SuggestionsOutcome.Isrc
        // `words`, or a kind a newer Worker adds: its songs, if it has any.
        else -> SuggestionsOutcome.Songs(songs)
    }
}

private fun suggestions(json: JsonArray): List<Suggestion>? = json.map { (it as? JsonObject)?.let(::suggestion) ?: return null }

private fun suggestion(json: JsonObject): Suggestion? =
    Suggestion(
        link = json.text("link") ?: return null,
        title = json.text("title") ?: return null,
        artist = json.text("artist") ?: return null,
        album = (json.nullableText("album") ?: return null).text,
        cover = (json.nullableText("cover") ?: return null).text,
    )
