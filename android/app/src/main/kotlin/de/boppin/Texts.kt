package de.boppin

import android.content.res.Resources

object Texts {
    fun says(refusal: Refusal, resources: Resources, withHint: Boolean = true): String {
        val (text, names) = refusalTexts[refusal.code] ?: return generic(resources)
        val values = names.map { refusal.values[it] ?: return generic(resources) }
        val said = resources.getString(text, *values.toTypedArray())
        if (!withHint) return said
        val hint = refusal.pasteInstead?.let { hint(it, resources) } ?: return said
        return "$said $hint"
    }

    fun says(note: PasteBox.Note, resources: Resources): String = when (note) {
        PasteBox.Note.Finding -> resources.getString(R.string.songSearchFinding)

        PasteBox.Note.NoneFound -> resources.getString(R.string.songSearchNone)

        PasteBox.Note.KeepTyping -> resources.getString(
            R.string.songSearchShort,
            PasteBoxRules.MIN_LETTERS.toString()
        )

        PasteBox.Note.EmptyBox -> resources.getString(R.string.songSearchEmpty)

        is PasteBox.Note.Refused -> says(note.refusal, resources)
    }

    /** A code without a text here comes from a newer Worker, and this text says to update boppin. */
    private fun generic(resources: Resources): String = resources.getString(R.string.noSuchEndpoint)

    private fun hint(pasteInstead: Refusal.PasteInstead, resources: Resources): String? {
        val names = pasteInstead.musicApps.map { it.name }
        val last = names.lastOrNull() ?: return null
        val musicApps = if (names.size ==
            1
        ) {
            last
        } else {
            resources.getString(R.string.musicAppsOr, last, names.dropLast(1).joinToString(", "))
        }
        val an = musicApps.firstOrNull()?.let { it in "AEIOU" } ?: false
        val text =
            when (pasteInstead.kind) {
                "songLink" -> if (an) R.string.pasteInsteadSongLinkAn else R.string.pasteInsteadSongLink

                "songLinkOrSong" ->
                    if (an) R.string.pasteInsteadSongLinkOrSongAn else R.string.pasteInsteadSongLinkOrSong

                else -> return null
            }
        return resources.getString(text, musicApps)
    }
}
