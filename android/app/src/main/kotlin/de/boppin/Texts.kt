package de.boppin

import android.content.res.Resources

/** What a refusal says, from the string resources `../libs/texts/generate.mjs` writes, in the language `resources` are in. */
object Texts {
    /**
     * What a refusal says under the Paste box: its own text, then what to paste instead. A code this boppin app has no
     * text for, or whose values don't fit its text, says the one generic text, with no hint. The Share card says the
     * refusal's own text alone, `withHint = false`: a share sheet has no Paste box to paste into.
     */
    fun says(refusal: Refusal, resources: Resources, withHint: Boolean = true): String {
        val (text, names) = refusalTexts[refusal.code] ?: return generic(resources)
        val values = names.map { refusal.values[it] ?: return generic(resources) }
        val said = resources.getString(text, *values.toTypedArray())
        if (!withHint) return said
        val hint = refusal.pasteInstead?.let { hint(it, resources) } ?: return said
        return "$said $hint"
    }

    /**
     * Each refusal's text and the value names it holds, in the string resource's order: sorted, as `%1$s`, `%2$s`. A
     * code missing here is unknown to this boppin app.
     */
    private val refusalTexts: Map<String, Pair<Int, List<String>>> =
        mapOf(
            "emptyPasteBox" to (R.string.emptyPasteBox to emptyList()),
            "pasteTooLong" to (R.string.pasteTooLong to emptyList()),
            "notALink" to (R.string.notALink to emptyList()),
            "unknownSite" to (R.string.unknownSite to emptyList()),
            "notASourceMusicApp" to (R.string.notASourceMusicApp to listOf("musicApp")),
            "boppinLinkNotABop" to (R.string.boppinLinkNotABop to emptyList()),
            "noSuchBop" to (R.string.noSuchBop to emptyList()),
            "notASong" to (R.string.notASong to emptyList()),
            "notASongLink" to (R.string.notASongLink to listOf("musicApp")),
            "musicAppShortLinkNotASong" to (R.string.musicAppShortLinkNotASong to emptyList()),
            "musicAppHasNoSong" to (R.string.musicAppHasNoSong to listOf("musicApp")),
            "isrcNotFound" to (R.string.isrcNotFound to listOf("isrc")),
            "songNotFound" to (R.string.songNotFound to emptyList()),
            "musicAppNotAnswering" to (R.string.musicAppNotAnswering to emptyList()),
            "lookFailed" to (R.string.lookFailed to emptyList()),
            "noSuchEndpoint" to (R.string.noSuchEndpoint to emptyList()),
            "appTooOld" to (R.string.appTooOld to emptyList()),
            "noConnection" to (R.string.noConnection to emptyList()),
            "songSearchShort" to (R.string.songSearchShort to listOf("letters")),
            "songSearchLimit" to (R.string.songSearchLimit to emptyList()),
            "songSearchDown" to (R.string.songSearchDown to emptyList()),
        )

    /** A note under the Paste box, as boppin.de's says it. */
    fun says(note: PasteBox.Note, resources: Resources): String =
        when (note) {
            PasteBox.Note.Finding -> resources.getString(R.string.songSearchFinding)
            PasteBox.Note.NoneFound -> resources.getString(R.string.songSearchNone)
            PasteBox.Note.KeepTyping -> resources.getString(R.string.songSearchShort, PasteBoxRules.MIN_LETTERS.toString())
            PasteBox.Note.EmptyBox -> resources.getString(R.string.songSearchEmpty)
            is PasteBox.Note.Refused -> says(note.refusal, resources)
        }

    /** A newer Worker's code: updating boppin is what gives it a text. */
    private fun generic(resources: Resources): String = resources.getString(R.string.noSuchEndpoint)

    /** As the Worker writes it for the website (`../worker/src/refusal-text.ts`), from the names the answer gives. */
    private fun hint(pasteInstead: Refusal.PasteInstead, resources: Resources): String? {
        val names = pasteInstead.musicApps.map { it.name }
        val last = names.lastOrNull() ?: return null
        val musicApps = if (names.size == 1) last else resources.getString(R.string.musicAppsOr, last, names.dropLast(1).joinToString(", "))
        // English's "an Apple Music song link": each kind has a text for either article, the same text in German.
        val an = musicApps.firstOrNull()?.let { it in "AEIOU" } ?: false
        val text =
            when (pasteInstead.kind) {
                "songLink" -> if (an) R.string.pasteInsteadSongLinkAn else R.string.pasteInsteadSongLink
                "songLinkOrSong" -> if (an) R.string.pasteInsteadSongLinkOrSongAn else R.string.pasteInsteadSongLinkOrSong
                else -> return null
            }
        return resources.getString(text, musicApps)
    }
}
