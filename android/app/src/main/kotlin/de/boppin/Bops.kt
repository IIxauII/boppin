package de.boppin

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
data class MusicAppLink(val id: String, val name: String, val url: String, val real: Boolean)

data class Refusal(
    val code: String,
    val values: Map<String, String> = emptyMap(),
    val canRetry: Boolean,
    val pasteInstead: PasteInstead? = null
) {
    data class PasteInstead(val kind: String, val musicApps: List<SourceMusicApp>)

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

// Copies `SHARE_ID_PATTERN` in ../libs/bop/src/share-ids.ts.
internal fun isShareId(id: String): Boolean = id.length == BoppinLinkAddresses.SHARE_ID_LENGTH &&
    id.all { it in '0'..'9' || it in 'A'..'Z' || it in 'a'..'z' }

internal fun pasteOutcome(body: String): PasteOutcome = outcome(body, PasteOutcome::Refused) { answer: SentBopAnswer ->
    bop(answer.bop)?.let { PasteOutcome.Made(it, answer.looking) }
        ?: PasteOutcome.Refused(Refusal.notBoppinsAnswer)
}

/** Read by the body alone, not the status: a proxy's 200 can be a challenge page. */
internal inline fun <reified Sent : Any, Outcome> outcome(
    body: String,
    refused: (Refusal) -> Outcome,
    answered: (Sent) -> Outcome
): Outcome = sent<Sent>(body)?.let(answered)
    ?: refused(sent<SentRefusalAnswer>(body)?.let { refusal(it.refusal) } ?: Refusal.notBoppinsAnswer)

private fun bop(sent: SentBop): Bop? {
    if (!isShareId(sent.id) || !LinkOut.isWebUrl(sent.shortLink)) return null
    if (sent.cover != null && !LinkOut.isWebUrl(sent.cover)) return null
    if (sent.musicApps.any { !LinkOut.isWebUrl(it.url) }) return null
    return Bop(
        id = sent.id,
        shortLink = sent.shortLink,
        title = sent.title,
        artist = sent.artist,
        album = sent.album,
        cover = sent.cover,
        shown = sent.shown,
        musicApps = sent.musicApps.map { MusicAppLink(it.id, it.name, it.url, it.real) }
    )
}

internal fun refusal(sent: SentRefusal): Refusal = Refusal(
    code = sent.code,
    values = sent.values,
    canRetry = sent.canRetry,
    pasteInstead = sent.pasteInstead?.let { hint ->
        Refusal.PasteInstead(hint.kind, hint.musicApps.map { Refusal.SourceMusicApp(it.id, it.name) })
    }
)
