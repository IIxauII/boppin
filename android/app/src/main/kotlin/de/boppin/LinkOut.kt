package de.boppin

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri

/**
 * A link that leaves the boppin app: the system opens it in the app that claims its address, a music app for its own
 * links, or else in the browser. Never in a browser inside the boppin app.
 */
object LinkOut {
    fun intent(url: String): Intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE)

    /**
     * Whether it opened. Nothing happens when nothing on the device opens it, as on a phone with no browser left, or
     * when the app that claims it won't be opened by others: the address comes from the Worker, so any app may claim
     * it. `ownTask` opens it in its app's own task rather than on top of boppin, as Auto-open does.
     */
    fun open(context: Context, url: String, ownTask: Boolean = false): Boolean =
        try {
            context.startActivity(intent(url).apply { if (ownTask) addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) })
            true
        } catch (_: ActivityNotFoundException) {
            false
        } catch (_: SecurityException) {
            false
        }
}
