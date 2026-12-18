package de.boppin

class MusicAppOrder(musicApps: List<MusicAppLink>, shown: Int, saved: String?) {
    val shown: List<MusicAppLink>
    val more: List<MusicAppLink>

    init {
        val index = musicApps.indexOfFirst { it.id == saved }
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

    constructor(bop: Bop, saved: String?) : this(bop.musicApps, bop.shown, saved)

    /** The music apps whose marks stand on More apps. */
    val marksOnMore: List<MusicAppLink>
        get() = more.filter { it.id !in neverStacked }.take(MARKS_STACKED)

    private companion object {
        const val MARKS_STACKED = 4

        // TIDAL's Design Guidelines forbid overlapping its diamond, so the next music app's mark takes its place.
        val neverStacked = setOf("tidal")
    }
}
