package de.boppin

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent

/**
 * What Copy and Share on a Bop page, and the Share entry, pass on: the short link alone, so a chat shows boppin's link
 * preview.
 */
class PassOn(bop: Bop) {
    val link: String = bop.shortLink

    /** The share sheet's header, over the link, as iOS has it. The system cuts a long one off. */
    val header: String = "${bop.title} · ${bop.artist}"

    fun copy(context: Context) {
        context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText(Boppin.NAME, link))
    }

    /**
     * The title goes on the shared intent, not the chooser: from Android 10 the sheet ignores a chooser's title for
     * ACTION_SEND and shows the shared intent's over the link it previews. Android 8 and 9 show no preview.
     */
    fun shareIntent(): Intent =
        Intent.createChooser(
            Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, link).putExtra(Intent.EXTRA_TITLE, header),
            null,
        )
}
