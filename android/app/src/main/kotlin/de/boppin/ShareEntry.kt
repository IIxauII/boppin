package de.boppin

import android.app.Application
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import androidx.annotation.StringRes
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/**
 * "boppin" in a music app's share sheet: makes the bop from the text the music app shared, as it came, waiting as a
 * paste waits (`Wait`), and hands its short link alone to the Second share sheet, the system's own, with `ownEntries`,
 * the Share entry and Open in boppin, left out of it so nobody loops. The shared text is held only for Try again, and never logged.
 */
class ShareEntry(
    private val scope: CoroutineScope,
    private val makeBop: suspend (String) -> PasteOutcome,
    private val ownEntries: List<ComponentName>,
    /** The song's cover for the Second share sheet's header, if it comes in time ([SharedCover]). */
    private val cover: suspend (Bop) -> Uri? = { null }
) {
    sealed interface State {
        /** The Share card shows the turning record and Close, and no words: the record carries them for a screen reader. */
        data class Waiting(val takingAWhile: Boolean) : State {
            @get:StringRes
            val says: Int get() = Wait.says(takingAWhile)
        }

        data class Refused(val refusal: Refusal) : State

        /** The bop is made, which ends the wait: the Second share sheet takes the Share card's place once its cover came, or is late. */
        class HandOver(val secondShareSheet: Deferred<Intent>) : State
    }

    companion object {
        /**
         * A share is taken only with text, and no longer than a paste: else it ends without a Share card or a message
         * (`../libs/paste/cases/longest-paste.json`).
         */
        fun takes(text: String?): Boolean = !text.isNullOrBlank() && !PasteBoxRules.tooLong(text)
    }

    private val current = MutableStateFlow<State>(State.Waiting(takingAWhile = false))
    val state: StateFlow<State> = current.asStateFlow()

    private var shared: String? = null

    /** Only where trying again can help, as the refusal's `canRetry` says: a music app that didn't answer, no connection. */
    val canTryAgain: Boolean
        get() = (current.value as? State.Refused)?.refusal?.canRetry == true

    /** Shares the first text it is given: a later call, from the activity made again, changes nothing. */
    fun share(text: String) {
        if (shared != null) return
        shared = text
        bop(text)
    }

    fun tryAgain() {
        val text = shared ?: return
        if (canTryAgain) bop(text)
    }

    private fun bop(text: String) {
        current.value = State.Waiting(takingAWhile = false)
        scope.launch {
            current.value =
                when (
                    val outcome = Wait.answer({ current.value = State.Waiting(takingAWhile = true) }) {
                        makeBop(text)
                    }
                ) {
                    is PasteOutcome.Made -> State.HandOver(scope.async { secondShareSheet(outcome.bop) })
                    is PasteOutcome.Refused -> State.Refused(outcome.refusal)
                }
        }
    }

    private suspend fun secondShareSheet(bop: Bop): Intent =
        PassOn(bop).shareIntent(cover(bop)).putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, ownEntries.toTypedArray())
}

/** Open in boppin's name: an activity-alias of MainActivity in the manifest, with no class to name it by. */
const val OPEN_IN_BOPPIN = "de.boppin.OpenInBoppin"

/**
 * The share outlives the activity, so turning the phone doesn't send it twice, and ends with it: Close or Back cancels
 * the request, and nothing of the shared text is kept.
 */
class ShareEntryModel(app: Application) : AndroidViewModel(app) {
    val entry = ShareEntry(
        viewModelScope,
        BoppinApi(BuildConfig.API_BASE)::makeBop,
        listOf(ComponentName(app, ShareEntryActivity::class.java), ComponentName(app, OPEN_IN_BOPPIN)),
        SharedCover(app)::of
    )
}
