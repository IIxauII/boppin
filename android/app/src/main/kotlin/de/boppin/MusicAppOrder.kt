package de.boppin

/**
 * The music apps a Bop page lists: the Saved music app first, then the rest in the Worker's order; the first `shown`
 * of them, then the rest behind More apps (`../libs/catalog/cases/saved-music-app-first.json`).
 */
class MusicAppOrder(musicApps: List<MusicAppLink>, shown: Int, saved: String?) {
    val shown: List<MusicAppLink>
    val more: List<MusicAppLink>

    init {
        val index = musicApps.indexOfFirst { it.id == saved }
        // A Saved music app the list doesn't hold moves nothing.
        val ordered = if (index <
            0
        ) {
            musicApps
        } else {
            listOf(musicApps[index]) + musicApps.filterIndexed { i, _ -> i != index }
        }
        val cut = shown.coerceIn(0, ordered.size)
        this.shown = ordered.take(cut)
        more = ordered.drop(cut)
    }

    /** `saved` is the Saved music app's id; null for Ask each time. */
    constructor(bop: Bop, saved: String?) : this(bop.musicApps, bop.shown, saved)
}
