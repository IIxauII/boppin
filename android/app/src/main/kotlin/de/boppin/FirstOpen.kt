package de.boppin

import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

class FirstOpen(context: Context, private val saved: SavedMusicApp) {
    private val kept: SharedPreferences = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
    private val current = MutableStateFlow<MusicApp?>(null)

    /** Stays in memory: which music app was opened is never written to the device. */
    private var firstOpened: MusicApp? = null
    private var wentAwayAfterOpening = false

    private var bopPage: String? = null
    private var askedOn: String? = null

    /** Set as the slides open, not as they close, so a person who leaves on slide 1 doesn't see them again. */
    var slidesShown: Boolean = kept.getBoolean(SLIDES_SHOWN, false)
        private set

    private var nextTimeAsked: Boolean = kept.getBoolean(NEXT_TIME_ASKED, false)

    val asking: StateFlow<MusicApp?> = current.asStateFlow()

    fun slidesOpened() {
        slidesShown = true
        kept.edit { putBoolean(SLIDES_SHOWN, true) }
    }

    fun chose(musicApp: MusicApp) {
        saved.save(musicApp)
        settleNextTime()
    }

    fun opened(musicApp: MusicApp) {
        if (nextTimeAsked || firstOpened != null) return
        firstOpened = musicApp
    }

    fun wentAway() {
        if (firstOpened != null) wentAwayAfterOpening = true
    }

    fun cameBack() {
        val musicApp = firstOpened
        if (!wentAwayAfterOpening || musicApp == null || nextTimeAsked) return
        if (saved.musicApp.value == null) {
            current.value = musicApp
            askedOn = bopPage
        }
        settleNextTime()
    }

    fun showing(bopPage: String?) {
        this.bopPage = bopPage
        if (bopPage != askedOn) current.value = null
    }

    /** [showing] alone would keep the question up where the next Bop page is the same song's. */
    fun leftBopPage() {
        bopPage = null
        current.value = null
    }

    /** A music app saved in Settings while the question was up is the person's later choice, so it is kept. */
    fun answer(yes: Boolean) {
        val musicApp = current.value ?: return
        if (yes && saved.musicApp.value == null) saved.save(musicApp)
        current.value = null
    }

    private fun settleNextTime() {
        nextTimeAsked = true
        kept.edit { putBoolean(NEXT_TIME_ASKED, true) }
    }

    companion object {
        fun skipsWhereLinksOpen(listed: MusicAppsOutcome?): Boolean = listed is MusicAppsOutcome.Refused

        private const val FILE = "first-open"
        private const val SLIDES_SHOWN = "slidesShown"
        private const val NEXT_TIME_ASKED = "nextTimeAsked"
    }
}
