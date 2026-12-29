package de.boppin

// Read as written: Android's own parser finds a music app's host in some malformed addresses where the Catalog finds none.
private val ADDRESS = Regex("""^https://([a-z0-9.-]+)(?:[/?#]|$)""", RegexOption.IGNORE_CASE)

/** No real music app can be installed on a runner, so in a debug build this host stands for any music app's. */
const val STAND_IN_LINK_HOST = "music-app.stand-in.test"

fun isOnLinkHost(link: String, musicAppId: String): Boolean {
    val host = ADDRESS.find(link)?.groupValues?.get(1)?.lowercase() ?: return false
    if (host.startsWith(".") || host.contains("..")) return false
    if (BuildConfig.DEBUG && host == STAND_IN_LINK_HOST) return true
    return MusicAppLinkHosts.BY_MUSIC_APP[musicAppId].orEmpty().any {
        if (it.startsWith("*.")) {
            val suffix = it.drop(1)
            host.length > suffix.length && host.endsWith(suffix)
        } else {
            host == it
        }
    }
}

val everyLinkHost: Set<String> = MusicAppLinkHosts.BY_MUSIC_APP.values.flatten().toSet()
