package de.boppin

import android.app.Application
import android.content.ComponentName
import android.content.Intent
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.async

/**
 * "boppin" in a music app's share sheet: makes the bop from the text the music app shared, as it came, and hands its
 * short link alone to the Second share sheet, the system's own, with `ownEntry` left out of it so nobody loops.
 */
class ShareEntry(private val api: BoppinApi, private val ownEntry: ComponentName) {
    sealed interface Outcome {
        data class HandOver(val secondShareSheet: Intent) : Outcome

        data class Refused(val refusal: Refusal) : Outcome
    }

    suspend fun share(text: String): Outcome =
        when (val made = api.makeBop(text)) {
            is PasteOutcome.Made -> Outcome.HandOver(PassOn(made.bop).shareIntent().putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, arrayOf(ownEntry)))
            is PasteOutcome.Refused -> Outcome.Refused(made.refusal)
        }
}

/**
 * The share outlives the activity, so turning the phone doesn't send it twice. The shared text is held only by the
 * request under way: never saved, so nothing of it is kept once the Share entry ends.
 */
class ShareEntryModel(app: Application) : AndroidViewModel(app) {
    private val entry = ShareEntry(BoppinApi(BuildConfig.API_BASE), ComponentName(app, ShareEntryActivity::class.java))
    private var sharing: Deferred<ShareEntry.Outcome>? = null

    /** The share of the first text it is given: a later call, from the activity made again, waits on the same one. */
    fun shareOnce(text: String): Deferred<ShareEntry.Outcome> = sharing ?: viewModelScope.async { entry.share(text) }.also { sharing = it }
}
