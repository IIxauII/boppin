package de.boppin

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import androidx.core.net.toUri
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

object LinkOut {
    // Copies `plainHttpsUrl` in ../libs/catalog/src/catalog.ts.
    private val PLAIN_HTTPS_AUTHORITY = Regex("""^https://([^/?#\s]+)(?:[/?#]|$)""", RegexOption.IGNORE_CASE)

    fun isWebUrl(url: String): Boolean {
        if (url != url.trim()) return false
        val authority = PLAIN_HTTPS_AUTHORITY.find(url)?.groupValues?.get(1) ?: return false
        if (authority.any { it == '@' || it == ':' || it == '\\' }) return false
        val parsed = url.toHttpUrlOrNull() ?: return false
        return parsed.scheme == "https" &&
            parsed.host.isNotBlank() &&
            parsed.username.isEmpty() &&
            parsed.password.isEmpty() &&
            parsed.port == 443
    }

    fun intent(url: String): Intent = intent(inSmallLetters(url))

    private fun intent(uri: Uri): Intent = Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE)

    private fun isAllowed(uri: Uri): Boolean = uri.scheme == "https" && !uri.host.isNullOrBlank()

    /** Android finds an app for a scheme and a host only in small letters, and a shared link can come in capitals. */
    private fun inSmallLetters(url: String): Uri {
        val uri = url.toUri().normalizeScheme()
        val authority = uri.encodedAuthority ?: return uri
        return uri.buildUpon().encodedAuthority(authority.lowercase()).build()
    }

    fun open(context: Context, url: String, ownTask: Boolean = false): Boolean = start(context, url, ownTask) { call ->
        if (boppinTakes(context, call)) otherThanBoppin(context, call) else null
    }

    /** For a link boppin caught and can't send on: it opens as if boppin weren't there. */
    fun openInTheBrowser(context: Context, url: String): Boolean =
        start(context, url, ownTask = true) { context.packageManager.defaultBrowser() }

    private fun start(context: Context, url: String, ownTask: Boolean, opensIn: (Intent) -> String?): Boolean {
        if (!isWebUrl(url)) return false
        return try {
            val uri = inSmallLetters(url)
            if (!isAllowed(uri)) return false
            val call = intent(uri).apply { if (ownTask) addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
            context.startActivity(call.setPackage(opensIn(call)))
            true
        } catch (_: ActivityNotFoundException) {
            false
        } catch (_: SecurityException) {
            // The address comes from the Worker, so it may be claimed by an app that others aren't allowed to open.
            false
        } catch (_: IllegalArgumentException) {
            false
        }
    }

    /** A plain open call for such a link would come back to boppin (#389). */
    private fun boppinTakes(context: Context, call: Intent): Boolean =
        context.packageManager.takers(Intent(call).setPackage(context.packageName)).isNotEmpty()

    /** For a web link Android names either the app approved for it or the browsers. */
    private fun otherThanBoppin(context: Context, call: Intent): String {
        val packages = context.packageManager
        val browsers = packages.browsers()
        return packages.takers(call).firstOrNull { it != context.packageName && it !in browsers }
            ?: packages.defaultBrowser(browsers)
    }

    private val anyPage get() = intent("https://an-ordinary-page.invalid")

    private fun PackageManager.browsers(): List<String> = takers(anyPage)

    private fun PackageManager.defaultBrowser(among: List<String> = browsers()): String {
        // With no default browser, Android picks its own chooser here, which can't be named.
        return resolveActivity(anyPage, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName
            ?.takeIf { it in among }
            ?: among.firstOrNull()
            ?: throw ActivityNotFoundException("No browser is installed")
    }

    private fun PackageManager.takers(call: Intent): List<String> =
        queryIntentActivities(call, PackageManager.MATCH_DEFAULT_ONLY).map { it.activityInfo.packageName }
}
