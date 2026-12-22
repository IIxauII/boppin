package de.boppin

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import androidx.core.net.toUri

object LinkOut {
    fun intent(url: String): Intent =
        Intent(Intent.ACTION_VIEW, inSmallLetters(url)).addCategory(Intent.CATEGORY_BROWSABLE)

    /** Android finds an app for a scheme and a host only in small letters, and a shared link can come in capitals. */
    private fun inSmallLetters(url: String): Uri {
        val uri = url.toUri().normalizeScheme()
        val authority = uri.encodedAuthority ?: return uri
        return uri.buildUpon().encodedAuthority(authority.lowercase()).build()
    }

    fun open(context: Context, url: String, ownTask: Boolean = false): Boolean = try {
        val call = intent(url).apply { if (ownTask) addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
        if (boppinTakes(context, call)) call.setPackage(otherThanBoppin(context, call))
        context.startActivity(call)
        true
    } catch (_: ActivityNotFoundException) {
        false
    } catch (_: SecurityException) {
        // The address comes from the Worker, so it may be claimed by an app that others aren't allowed to open.
        false
    }

    /** A plain open call for such a link would come back to boppin (#389). */
    private fun boppinTakes(context: Context, call: Intent): Boolean =
        context.packageManager.takers(Intent(call).setPackage(context.packageName)).isNotEmpty()

    /** For a web link Android names either the app approved for it or the browsers. */
    private fun otherThanBoppin(context: Context, call: Intent): String {
        val packages = context.packageManager
        val others = packages.takers(call).filter { it != context.packageName }
        val anyPage = intent("https://an-ordinary-page.invalid")
        val browsers = packages.takers(anyPage)
        return others.firstOrNull { it !in browsers }
            // With no default browser, Android picks its own chooser here, which can't be named.
            ?: packages.resolveActivity(anyPage, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName
                ?.takeIf { it in browsers }
            ?: browsers.firstOrNull()
            ?: throw ActivityNotFoundException("No app but boppin opens ${call.data}")
    }

    private fun PackageManager.takers(call: Intent): List<String> =
        queryIntentActivities(call, PackageManager.MATCH_DEFAULT_ONLY).map { it.activityInfo.packageName }
}
