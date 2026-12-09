package de.boppin

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent

/** What Copy and Share on a Bop page pass on: the short link alone, so a chat shows boppin's link preview. */
class PassOn(bop: Bop) {
    val link: String = bop.shortLink

    fun copy(context: Context) {
        context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText(Boppin.NAME, link))
    }

    fun shareIntent(): Intent = Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, link), null)
}
