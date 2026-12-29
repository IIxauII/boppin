package de.boppin

import android.app.Application
import android.content.ComponentName
import android.content.Context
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

class ShareEntry(
    private val scope: CoroutineScope,
    private val makeBop: suspend (String) -> PasteOutcome,
    private val ownEntries: List<ComponentName>,
    private val cover: suspend (Bop) -> Uri? = { null }
) {
    sealed interface State {
        data class Waiting(val takingAWhile: Boolean) : State {
            @get:StringRes
            val says: Int get() = Wait.says(takingAWhile)
        }

        data class Refused(val refusal: Refusal) : State

        class HandOver(val secondShareSheet: Deferred<Intent>) : State
    }

    companion object {
        fun takes(text: String?): Boolean = !text.isNullOrBlank() && !PasteBoxRules.tooLong(text)
    }

    private val current = MutableStateFlow<State>(State.Waiting(takingAWhile = false))
    val state: StateFlow<State> = current.asStateFlow()

    private var shared: String? = null

    val canTryAgain: Boolean
        get() = (current.value as? State.Refused)?.refusal?.canRetry == true

    fun share(text: String) {
        // The activity shares again when it is made again, as after a turn of the phone.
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

/** An activity-alias in the manifest, with no class to name it by. */
const val OPEN_IN_BOPPIN = "de.boppin.OpenInBoppin"

fun shareSheetEntries(context: Context): List<ComponentName> = listOf(
    ComponentName(context, ShareEntryActivity::class.java),
    ComponentName(context, OPEN_IN_BOPPIN),
    ComponentName(context, OpenInMyMusicAppActivity::class.java)
)

internal fun Intent.safeStringExtra(name: String): String? = try {
    getStringExtra(name)
} catch (_: RuntimeException) {
    null
}

val Intent.sharedText: String?
    get() = try {
        getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
    } catch (_: RuntimeException) {
        null
    }

class ShareEntryModel(app: Application) : AndroidViewModel(app) {
    val entry = ShareEntry(
        viewModelScope,
        BoppinApi(BuildConfig.API_BASE)::makeBop,
        shareSheetEntries(app),
        SharedCover(app)::of
    )
}
