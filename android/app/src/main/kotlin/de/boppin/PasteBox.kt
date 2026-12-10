package de.boppin

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/**
 * The Paste box on the boppin app's first screen: where a paste has got to. The text field keeps its own text and
 * tells the box each change, as a person makes it. A paste lands the Maker on the bop's Bop page, never Auto-opened,
 * and while its look runs, `liveBop` fills it with each real link as it is found, until the Maker leaves it.
 */
class PasteBox(
    private val scope: CoroutineScope,
    private val makeBop: suspend (String) -> PasteOutcome,
    private val liveBop: (Bop) -> Flow<Bop>,
) {
    sealed interface State {
        data object Ready : State

        data object Bopping : State

        data class Refused(val refusal: Refusal) : State

        /** The Maker lands on the bop's Bop page; `looking` is true while a look for the bop runs. */
        data class Made(val bop: Bop, val looking: Boolean) : State
    }

    private val current = MutableStateFlow<State>(State.Ready)
    val state: StateFlow<State> = current.asStateFlow()

    /** The text of the paste a refusal answered, for Try again; never logged. */
    private var refusedPaste: String? = null

    /** Held here, not by the Bop page, so turning the phone neither loses a found link nor listens again. */
    private var listening: Job? = null

    /** Only where trying again can help: a music app that didn't answer, or no connection. */
    val canTryAgain: Boolean
        get() = (current.value as? State.Refused)?.refusal?.canRetry == true

    /** A refusal goes once the box changes; a link that arrives pasted bops at once. */
    fun changed(old: String, new: String) {
        if (current.value == State.Bopping || old == new) return
        if (current.value is State.Refused) current.value = State.Ready
        if (PasteBoxRules.onArrival(new, pasted = PasteBoxRules.arrivedPasted(old, new)) == PasteBoxRules.OnArrival.Bop) bop(new)
    }

    /** Return on the keyboard: a link bops. Words wait for Song search (#205). */
    fun submit(text: String) {
        if (PasteBoxRules.isLink(text.trim())) bop(text)
    }

    fun tryAgain() {
        val paste = refusedPaste ?: return
        if (canTryAgain) bop(paste)
    }

    fun leftBopPage() {
        listening?.cancel()
        listening = null
        current.value = State.Ready
    }

    private fun bop(paste: String) {
        if (current.value == State.Bopping) return
        current.value = State.Bopping
        scope.launch {
            when (val outcome = makeBop(paste)) {
                is PasteOutcome.Made -> {
                    refusedPaste = null
                    current.value = State.Made(outcome.bop, outcome.looking)
                    if (outcome.looking) listen(outcome.bop)
                }
                is PasteOutcome.Refused -> {
                    refusedPaste = paste
                    current.value = State.Refused(outcome.refusal)
                }
            }
        }
    }

    private fun listen(bop: Bop) {
        listening?.cancel()
        listening =
            scope.launch {
                liveBop(bop).collect { found ->
                    (current.value as? State.Made)?.let { current.value = it.copy(bop = found) }
                }
            }
    }
}

/** The Paste box's rules the boppin apps share with boppin.de's (`../website/src/paste-box-rules.ts`). */
object PasteBoxRules {
    enum class OnArrival { Bop, LinkRow, IsrcRow, NoRow }

    // `LINK_PATTERN` in ../libs/paste/src/link-url.ts and `ISRC_PATTERN` in ../libs/paste/src/isrc.ts.
    private val link = Regex("""https?://[^\s<>"']+""", RegexOption.IGNORE_CASE)
    private val isrc = Regex("""(?:isrc[\s:]*)?[a-z]{2}[-\s]?[a-z0-9]{3}[-\s]?\d{2}[-\s]?\d{5}""", RegexOption.IGNORE_CASE)

    /**
     * What text that just arrived in the box does by itself: a pasted link or ISRC bops at once, a typed one gets its
     * row, "Bop this link" or "Bop this ISRC"; words get none.
     */
    fun onArrival(text: String, pasted: Boolean): OnArrival {
        val trimmed = text.trim()
        return when {
            !isLink(trimmed) -> OnArrival.NoRow
            pasted -> OnArrival.Bop
            isIsrc(trimmed) -> OnArrival.IsrcRow
            else -> OnArrival.LinkRow
        }
    }

    /**
     * Compose's text field tells no paste from typing, so the edit's shape does: typing puts in one character at a
     * time, a paste more, even over a selection as long as itself.
     */
    fun arrivedPasted(old: String, new: String): Boolean {
        val shorter = minOf(old.length, new.length)
        var same = 0
        while (same < shorter && old[same] == new[same]) same++
        var sameAtEnd = 0
        while (sameAtEnd < shorter - same && old[old.length - 1 - sameAtEnd] == new[new.length - 1 - sameAtEnd]) sameAtEnd++
        return new.length - same - sameAtEnd > 1
    }

    // A bare host and path is not a link here: it goes as words, as on boppin.de.
    fun isLink(text: String): Boolean = link.containsMatchIn(text) || text.startsWith("spotify:") || isIsrc(text)

    private fun isIsrc(text: String): Boolean = isrc.matches(text)
}
