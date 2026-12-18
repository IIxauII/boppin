package de.boppin

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri

class PassOn(bop: Bop) {
    /** Passed on alone, with no text around it, so a chat shows boppin's link preview. */
    val link: String = bop.shortLink

    val header: String = songLine(bop.title, bop.artist)

    fun copy(context: Context) {
        context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText(Boppin.NAME, link))
    }

    fun shareIntent(cover: Uri? = null): Intent {
        // From Android 10 the share sheet ignores a chooser's title for ACTION_SEND and shows the shared intent's.
        val send =
            Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, link).putExtra(
                Intent.EXTRA_TITLE,
                header
            )
        if (cover != null) {
            // The share sheet reads its header's picture from the ClipData, and the read grant only comes with it.
            send.clipData = ClipData.newRawUri(null, cover)
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        return Intent.createChooser(send, null)
    }
}

fun songLine(title: String, artist: String): String = if (artist.isEmpty()) title else "$title – $artist"
