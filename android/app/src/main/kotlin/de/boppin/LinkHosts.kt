package de.boppin

import androidx.core.net.toUri

object LinkHosts {
    fun has(link: String, musicApp: String): Boolean {
        val uri = link.toUri()
        val host = uri.host?.lowercase()
        if (uri.scheme?.lowercase() != "https" || host == null) return false
        return MusicAppLinkHosts.BY_MUSIC_APP[musicApp].orEmpty().any {
            if (it.startsWith("*.")) host.endsWith(it.drop(1)) else host == it
        }
    }
}
