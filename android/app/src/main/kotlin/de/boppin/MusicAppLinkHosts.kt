// Written by `mise run //libs/catalog:marks` from CATALOG in libs/catalog/src/catalog.ts: a change goes there.
package de.boppin

object MusicAppLinkHosts {
    val BY_MUSIC_APP: Map<String, List<String>> =
        mapOf(
            "spotify" to listOf("open.spotify.com"),
            "apple" to listOf("music.apple.com", "geo.music.apple.com"),
            "deezer" to listOf("deezer.com", "www.deezer.com"),
            "youtube" to listOf("music.youtube.com"),
            "tidal" to listOf("tidal.com"),
            "amazon" to listOf("music.amazon.com"),
            "soundcloud" to listOf("soundcloud.com"),
            "qobuz" to listOf("open.qobuz.com"),
            "audiomack" to listOf("audiomack.com"),
            "qqmusic" to listOf("y.qq.com", "i.y.qq.com"),
            "bandcamp" to listOf("*.bandcamp.com"),
        )
}
