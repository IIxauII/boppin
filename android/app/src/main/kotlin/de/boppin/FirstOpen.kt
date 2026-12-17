package de.boppin

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * The first-open slides, shown once, and the one-time "Go straight to … next time?" question for a person who skipped
 * slide 2 (`../libs/catalog/cases/next-time.json`). Beside the Saved music app, the boppin app keeps only whether each
 * was shown, in a file of its own on the device: which music app was opened stays in memory. `savedMusicApp` is the Saved
 * music app that counts now ([SavedMusicApp.counts]).
 */
class FirstOpen(context: Context, private val saved: SavedMusicApp, private val savedMusicApp: () -> MusicApp? = { saved.musicApp.value }) {
    private val kept: SharedPreferences = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
    private val current = MutableStateFlow<MusicApp?>(null)
    private var firstOpened: MusicApp? = null
    private var wentAwayAfterOpening = false

    /** The Bop page that shows, by its bop's id, and the one "next time?" was asked on. */
    private var bopPage: String? = null
    private var askedOn: String? = null

    /** Set as the slides open, not as they close, so a person who leaves on slide 1 doesn't see them again. */
    var slidesShown: Boolean = kept.getBoolean(SLIDES_SHOWN, false)
        private set

    /** Also set by a choice on slide 2: that person has their answer. */
    private var nextTimeAsked: Boolean = kept.getBoolean(NEXT_TIME_ASKED, false)

    /** The music app "next time?" names while it is up, else null. */
    val asking: StateFlow<MusicApp?> = current.asStateFlow()

    fun slidesOpened() {
        slidesShown = true
        kept.edit().putBoolean(SLIDES_SHOWN, true).apply()
    }

    fun chose(musicApp: MusicApp) {
        saved.save(musicApp)
        settleNextTime()
    }

    /** A music app's link was opened from a Bop page: only the first one opened counts. */
    fun opened(musicApp: MusicApp) {
        if (nextTimeAsked || firstOpened != null) return
        firstOpened = musicApp
    }

    /** The boppin app left the screen, not only turned with the phone. */
    fun wentAway() {
        if (firstOpened != null) wentAwayAfterOpening = true
    }

    /** A Saved music app set in Settings in the meantime settles the question unasked. */
    fun cameBack() {
        val musicApp = firstOpened
        if (!wentAwayAfterOpening || musicApp == null || nextTimeAsked) return
        if (savedMusicApp() == null) {
            current.value = musicApp
            askedOn = bopPage
        }
        settleNextTime()
    }

    /** The Bop page that shows now: "next time?" belongs to the one it was asked on, and goes unanswered with it. */
    fun showing(bopPage: String?) {
        this.bopPage = bopPage
        if (bopPage != askedOn) current.value = null
    }

    /** The Bop page goes, by Back or for what arrived, and the question with it: the next one may be the same song's. */
    fun leftBopPage() {
        bopPage = null
        current.value = null
    }

    /** A music app saved in Settings while the question was up is kept: it is the person's later choice. */
    fun answer(yes: Boolean) {
        val musicApp = current.value ?: return
        if (yes && savedMusicApp() == null) saved.save(musicApp)
        current.value = null
    }

    private fun settleNextTime() {
        nextTimeAsked = true
        kept.edit().putBoolean(NEXT_TIME_ASKED, true).apply()
    }

    companion object {
        /**
         * Without an answer, or any list to choose from, slide 2 would be an empty list: it is skipped as if Not now
         * was tapped. Not while the music apps are still being read.
         */
        fun skipsWhereLinksOpen(listed: MusicAppsOutcome?): Boolean = listed is MusicAppsOutcome.Refused

        private const val FILE = "first-open"
        private const val SLIDES_SHOWN = "slidesShown"
        private const val NEXT_TIME_ASKED = "nextTimeAsked"
    }
}
