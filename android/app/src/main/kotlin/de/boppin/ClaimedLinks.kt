package de.boppin

import java.net.URI
import java.net.URISyntaxException
import java.net.URLDecoder
import kotlin.time.Duration
import kotlin.time.Duration.Companion.seconds

/**
 * A bop's short link the boppin app claims (`app/src/main/AndroidManifest.xml`): `https://boppin.de/s/<8 characters>`.
 * The share ID is taken as it comes: the Worker refuses one that isn't a share ID as a missing bop. `browserOnly` is
 * an address whose query gives it its browser meaning (`?music-app`, `?made`, `?show` with a value): from Android 15
 * the claim leaves it to the browser, and on Android 14 and lower it opens here and shows the Bop page, with no
 * Auto-open and nothing saved.
 */
data class ClaimedLink(val id: String, val browserOnly: Boolean) {
    companion object {
        /** As Apple's claim file (`../website/public/.well-known/apple-app-site-association`): an item with no value has no meaning. */
        private val browserMeaning = setOf("music-app", "made", "show")

        fun of(address: String): ClaimedLink? {
            val uri =
                try {
                    URI(address)
                } catch (_: URISyntaxException) {
                    return null
                }
            if (uri.scheme != "https" || uri.host?.lowercase() != "boppin.de") return null
            val path = uri.path?.split("/") ?: return null
            if (path.size != 3 || path[0].isNotEmpty() || path[1] != "s" || path[2].length != 8) return null
            val items =
                uri.rawQuery?.split("&")?.map { item ->
                    val (name, value) = item.split("=", limit = 2).let { it[0] to it.getOrElse(1) { "" } }
                    URLDecoder.decode(name, "UTF-8") to URLDecoder.decode(value, "UTF-8")
                }.orEmpty()
            val browserOnly = items.any { (name, value) -> name in browserMeaning && value.isNotEmpty() }
            return ClaimedLink(path[2], browserOnly)
        }
    }
}

/**
 * The Auto-open rule boppin.de's Bop page follows (`../libs/bop/cases/auto-open.json`, `autoOpens` in
 * `../website/src/bop-page-rules.ts`). Times are since the bop was first asked for.
 */
object AutoOpen {
    /** Later, a phone may no longer open a music app without a tap (`autoOpenMs`). */
    val WITHIN: Duration = 10.seconds

    fun opens(link: MusicAppLink, foundAt: Duration, savedMusicApp: String?, maker: Boolean): Boolean =
        !maker && savedMusicApp != null && link.id == savedMusicApp && link.real && foundAt < WITHIN
}
