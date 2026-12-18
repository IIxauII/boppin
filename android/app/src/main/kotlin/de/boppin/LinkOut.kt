package de.boppin

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.core.net.toUri

object LinkOut {
    fun intent(url: String): Intent = Intent(Intent.ACTION_VIEW, url.toUri()).addCategory(Intent.CATEGORY_BROWSABLE)

    fun open(context: Context, url: String, ownTask: Boolean = false): Boolean = try {
        context.startActivity(intent(url).apply { if (ownTask) addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) })
        true
    } catch (_: ActivityNotFoundException) {
        false
    } catch (_: SecurityException) {
        // The address comes from the Worker, so it may be claimed by an app that others aren't allowed to open.
        false
    }
}
