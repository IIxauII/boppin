package de.boppin

/**
 * The music apps a Bop page lists, in the Worker's order: the first `shown` of them, then the rest behind More apps
 * (`../libs/catalog/cases/saved-music-app-first.json`).
 */
class MusicAppOrder(musicApps: List<MusicAppLink>, shown: Int) {
    val shown: List<MusicAppLink>
    val more: List<MusicAppLink>

    init {
        val cut = shown.coerceIn(0, musicApps.size)
        this.shown = musicApps.take(cut)
        more = musicApps.drop(cut)
    }

    constructor(bop: Bop) : this(bop.musicApps, bop.shown)
}
