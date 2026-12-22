package de.boppin

import androidx.annotation.StringRes
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

object Wait {
    val TAKING_A_WHILE: Duration = Look.Rules.takingAWhile.milliseconds

    val GIVE_UP: Duration = Look.Rules.giveUp.milliseconds

    @StringRes
    fun says(takingAWhile: Boolean): Int = if (takingAWhile) R.string.takingAWhile else R.string.pasteBoxBopping

    /** A Claimed link's wait asks no music app, so none can be taking a while. */
    @StringRes
    fun saysForAClaimedLink(takingAWhile: Boolean, opensIn: Boolean): Int = when {
        takingAWhile -> R.string.boppinTakingAWhile
        opensIn -> R.string.openingIn
        else -> R.string.pasteBoxBopping
    }

    suspend fun answer(onTakingAWhile: () -> Unit, makeBop: suspend () -> PasteOutcome): PasteOutcome =
        untilGiveUp(onTakingAWhile, makeBop) ?: PasteOutcome.Refused(Refusal.musicAppNotAnswering)

    suspend fun <T : Any> untilGiveUp(onTakingAWhile: () -> Unit, wait: suspend () -> T): T? =
        withTimeoutOrNull(GIVE_UP) {
            val clock =
                launch {
                    delay(TAKING_A_WHILE)
                    onTakingAWhile()
                }
            wait().also { clock.cancel() }
        }
}

val Refusal.isNoAnswer: Boolean get() = code == Refusal.noConnection.code
