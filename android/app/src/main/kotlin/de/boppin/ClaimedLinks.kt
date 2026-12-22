package de.boppin

import android.net.Uri
import androidx.core.net.toUri
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds

/**
 * From Android 15 the claim leaves a `neverAutoOpens` address to the browser, except one whose 10 s are over (`waited`),
 * but Android 14 and lower open every one here.
 */
data class ClaimedLink(val id: String, val neverAutoOpens: Boolean) {
    companion object {
        fun of(address: String): ClaimedLink? {
            val uri = address.toUri()
            if (uri.scheme != "https" || uri.host?.lowercase() != BoppinLinkAddresses.HOST) return null
            val path = uri.path?.split("/") ?: return null
            val bopPage = path.size == 3 && path[0].isEmpty() && path[1] == BoppinLinkAddresses.BOP_PAGE_FOLDER
            if (!bopPage || path[2].length != BoppinLinkAddresses.SHARE_ID_LENGTH) return null
            // `getQueryParameters` matches only a name as written, where a browser's `searchParams` decodes it.
            val neverAutoOpens =
                uri.encodedQuery.orEmpty().split("&").any { item ->
                    val name = item.substringBefore("=")
                    Uri.decode(name) in BoppinLinkAddresses.NEVER_AUTO_OPENS &&
                        item.substringAfter("=", "").isNotEmpty()
                }
            return ClaimedLink(path[2], neverAutoOpens)
        }
    }
}

object AutoOpen {
    val WITHIN: Duration = Look.Rules.autoOpenWithin.milliseconds

    fun opens(link: MusicAppLink, foundAt: Duration, savedMusicApp: String?, maker: Boolean): Boolean =
        !maker && savedMusicApp != null && link.id == savedMusicApp && link.real && foundAt < WITHIN
}
