package de.boppin

import androidx.annotation.StringRes
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds

/** A wait for a bop, the Paste box's and the Share entry's alike (`../libs/paste/cases/the-wait.json`). */
object Wait {
    /** Into a wait, when the record tells a screen reader it is taking a while. */
    val TAKING_A_WHILE: Duration = Look.Rules.takingAWhile.milliseconds

    /** Into a wait, when it gives up: the boppin app's own clock, on top of the request's longer limit. */
    val GIVE_UP: Duration = Look.Rules.giveUp.milliseconds

    /** What the record tells a screen reader (#297): "bopping" from the start, the second line from 2 s in. */
    @StringRes
    fun says(takingAWhile: Boolean): Int = if (takingAWhile) R.string.takingAWhile else R.string.pasteBoxBopping

    /**
     * A Claimed link's wait asks no music app (#296): "Opening in …" from the start where there is a Saved music app to
     * open, "bopping" where there is none, and boppin's own second line from 2 s in.
     */
    @StringRes
    fun saysForAClaimedLink(takingAWhile: Boolean, opensIn: Boolean): Int =
        when {
            takingAWhile -> R.string.boppinTakingAWhile
            opensIn -> R.string.openingIn
            else -> R.string.pasteBoxBopping
        }

    /**
     * The answer `makeBop` gives, or the give-up as a music app not answering, which can be tried again.
     * `onTakingAWhile` is called once, 2 s in, if no answer has come. Giving up cancels the request: its answer never
     * comes.
     */
    suspend fun answer(onTakingAWhile: () -> Unit, makeBop: suspend () -> PasteOutcome): PasteOutcome =
        withTimeoutOrNull(GIVE_UP) {
            val clock =
                launch {
                    delay(TAKING_A_WHILE)
                    onTakingAWhile()
                }
            makeBop().also { clock.cancel() }
        } ?: PasteOutcome.Refused(Refusal.musicAppNotAnswering)
}

/**
 * No answer at all, as the boppin app's API gives it: no connection, or the request timed out. It shows Try again alone,
 * with no sentence, and a screen reader is told Try again (`../libs/paste/cases/the-wait.json`, "no answer").
 */
val Refusal.isNoAnswer: Boolean get() = code == Refusal.noConnection.code
