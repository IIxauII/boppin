package de.boppin

// Read as written: Android's own parser finds a music app's host in some malformed addresses where the Catalog finds none.
private val ADDRESS = Regex("""^https://([a-z0-9.-]+)(?::[0-9]{1,5})?(?:[/?#]|$)""", RegexOption.IGNORE_CASE)

fun isOnLinkHost(link: String, musicAppId: String): Boolean {
    val host = ADDRESS.find(link)?.groupValues?.get(1)?.lowercase() ?: return false
    return MusicAppLinkHosts.BY_MUSIC_APP[musicAppId].orEmpty().any {
        if (it.startsWith("*.")) host.endsWith(it.drop(1)) else host == it
    }
}
