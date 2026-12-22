package de.boppin

// Read as written: Android's own parser finds a music app's host in some malformed addresses where the Catalog finds none.
private val ADDRESS = Regex("""^https://([a-z0-9.-]+)(?::[0-9]{1,5})?(?:[/?#]|$)""", RegexOption.IGNORE_CASE)

/** No real music app can be installed on a runner, so in a debug build this host stands for any music app's. */
const val STAND_IN_LINK_HOST = "music-app.stand-in.test"

fun isOnLinkHost(link: String, musicAppId: String): Boolean {
    val host = ADDRESS.find(link)?.groupValues?.get(1)?.lowercase() ?: return false
    if (BuildConfig.DEBUG && host == STAND_IN_LINK_HOST) return true
    return MusicAppLinkHosts.BY_MUSIC_APP[musicAppId].orEmpty().any { covers(it, host) }
}

val everyLinkHost: Set<String> = MusicAppLinkHosts.BY_MUSIC_APP.values.flatten().toSet()

/** Whether an address an app declares, such as `*.bandcamp.com`, takes in this host. */
fun covers(declared: String, host: String): Boolean =
    if (declared.startsWith("*.")) host.endsWith(declared.drop(1)) else host == declared
