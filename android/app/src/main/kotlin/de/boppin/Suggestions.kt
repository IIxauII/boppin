package de.boppin

data class Suggestion(val link: String, val title: String, val artist: String, val album: String?, val cover: String?)

sealed interface SuggestionsOutcome {
    data class Songs(val songs: List<Suggestion>) : SuggestionsOutcome

    /** Such as a bare host and path, which only the Worker can tell from words. */
    data object Link : SuggestionsOutcome

    data object Isrc : SuggestionsOutcome

    data class Refused(val refusal: Refusal) : SuggestionsOutcome
}

internal fun suggestionsOutcome(body: String): SuggestionsOutcome =
    outcome(body, SuggestionsOutcome::Refused) { answer: SentSuggestionsAnswer ->
        when (answer.kind) {
            "link" -> SuggestionsOutcome.Link

            "isrc" -> SuggestionsOutcome.Isrc

            // Also a kind a newer Worker adds.
            else -> SuggestionsOutcome.Songs(
                answer.songs.map { Suggestion(it.link, it.title, it.artist, it.album, it.cover) }
            )
        }
    }
