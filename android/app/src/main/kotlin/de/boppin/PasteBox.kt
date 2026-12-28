package de.boppin

import android.content.res.Resources
import androidx.annotation.StringRes
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.text.BreakIterator
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.TimeMark
import kotlin.time.TimeSource
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

class PasteBox(
    private val scope: CoroutineScope,
    private val makeBop: suspend (String) -> PasteOutcome,
    private val liveBop: (Bop, TimeMark) -> Flow<Bop>,
    private val suggest: suspend (String) -> SuggestionsOutcome = { SuggestionsOutcome.Songs(emptyList()) },
    text: MutableState<String> = mutableStateOf(""),
    private val readBop: suspend (String) -> PasteOutcome = { PasteOutcome.Refused(Refusal.noConnection) },
    private val timeSource: TimeSource = TimeSource.Monotonic
) {
    companion object {
        val PAUSE: Duration = Look.Times.suggestionsPause.milliseconds
    }

    sealed interface State {
        /** `Made` too, until the Bop page covers the box. */
        val holdsBox: Boolean get() = this is Waiting || this is Made

        data object Ready : State

        data class Waiting(val takingAWhile: Boolean, val cover: String? = null, val claimed: Claimed? = null) : State {
            @get:StringRes
            val says: Int get() = if (claimed ==
                null
            ) {
                Wait.says(takingAWhile)
            } else {
                Wait.saysForAClaimedLink(takingAWhile, opensIn = claimed.opensIn != null)
            }

            fun said(resources: Resources): String = resources.getString(says, claimed?.opensIn?.name)
        }

        data class Refused(val refusal: Refusal, val claimedLink: Boolean = false) : State

        data class Made(val bop: Bop, val looking: Boolean, val maker: Boolean = true, val picked: String? = null) :
            State
    }

    data class Claimed(val link: ClaimedLink, val opensIn: MusicApp?)

    sealed interface Panel {
        data object None : Panel

        data class Songs(val songs: List<Suggestion>) : Panel

        data class LinkRow(val link: String, val isrc: Boolean) : Panel

        data class Note(val note: PasteBox.Note) : Panel
    }

    sealed interface Note {
        data object Finding : Note

        data object NoneFound : Note

        data object KeepTyping : Note

        data object EmptyBox : Note

        data class Refused(val refusal: Refusal) : Note
    }

    private class Asking(val words: String, val job: Job) {
        var sent = false
    }

    /** Compose's state, not a flow: the text field reads it back in the same frame, or the keyboard's edits jump. */
    var text by text
        private set

    private val current = MutableStateFlow<State>(State.Ready)
    val state: StateFlow<State> = current.asStateFlow()

    private val shown = MutableStateFlow<Panel>(Panel.None)
    val panel: StateFlow<Panel> = shown.asStateFlow()

    private sealed interface Asked {
        data class Paste(val text: String, val cover: String?) : Asked

        data class Claim(val claimed: Claimed) : Asked
    }

    private var refused: Asked? = null

    private var autoOpen: AutoOpenOnce? = null

    private class AutoOpened(val url: String, val askedAt: TimeMark)

    private val autoOpened = Channel<AutoOpened>(Channel.BUFFERED)

    /** A link picked while boppin was out of sight is collected on coming back, which may be too late to open it. */
    val autoOpens: Flow<String> =
        autoOpened.receiveAsFlow().filter { it.askedAt.elapsedNow() < AutoOpen.WITHIN }.map { it.url }

    private val arrival = Channel<Unit>(Channel.CONFLATED)

    val arrivals: Flow<Unit> = arrival.receiveAsFlow()

    private var waiting: Job? = null

    /** Held here, not by the Bop page, so turning the phone neither loses a found link nor listens again. */
    private var listening: Job? = null

    private var answeredWords: String? = null

    private var asking: Asking? = null

    val canTryAgain: Boolean
        get() = (current.value as? State.Refused)?.refusal?.canRetry == true

    fun changed(new: String) {
        val old = text
        if (current.value.holdsBox || old == new) return
        text = new
        takeRefusalAway()
        if (PasteBoxRules.tooLong(new)) return show(Panel.None)
        val trimmed = new.trim()
        when (PasteBoxRules.onArrival(new, pasted = PasteBoxRules.arrivedPasted(old, new))) {
            PasteBoxRules.OnArrival.Bop -> bop(new)

            PasteBoxRules.OnArrival.LinkRow -> show(Panel.LinkRow(trimmed, isrc = false))

            PasteBoxRules.OnArrival.IsrcRow -> show(Panel.LinkRow(trimmed, isrc = true))

            PasteBoxRules.OnArrival.NoRow -> {
                val words = PasteBoxRules.songsAskedFor(new) ?: return show(Panel.None)
                if (words == answeredWords) return stopAsking()
                if (awaitsAnswer(words)) return
                val stays =
                    when (val now = shown.value) {
                        Panel.None, is Panel.Songs -> true

                        is Panel.LinkRow -> false

                        is Panel.Note ->
                            when (now.note) {
                                // A refusal isn't about these words, so it stays until the next answer.
                                is Note.Refused -> true

                                Note.Finding, Note.NoneFound, Note.KeepTyping, Note.EmptyBox -> false
                            }
                    }
                if (!stays) show(Panel.None)
                ask(words, PAUSE)
            }
        }
    }

    fun submit() {
        if (current.value.holdsBox || PasteBoxRules.tooLong(text)) return
        val trimmed = text.trim()
        if (PasteBoxRules.isLink(trimmed)) return bop(text)
        val row = shown.value as? Panel.LinkRow
        if (row != null && row.link == trimmed) return bop(row.link)
        val words =
            PasteBoxRules.songsAskedFor(text)
                ?: return show(Panel.Note(if (trimmed.isEmpty()) Note.EmptyBox else Note.KeepTyping))
        if (words == answeredWords) return
        takeRefusalAway()
        show(Panel.Note(Note.Finding), keepAsking = words)
        if (!awaitsAnswer(words)) ask(words, Duration.ZERO)
    }

    fun clear() {
        changed("")
    }

    fun pick(song: Suggestion) {
        bop(song.link, song.cover)
    }

    fun pick(link: String) {
        bop(link)
    }

    fun tryAgain() {
        if (!canTryAgain) return
        when (val asked = refused ?: return) {
            is Asked.Paste -> bop(asked.text, asked.cover)
            is Asked.Claim -> read(asked.claimed)
        }
    }

    fun open(link: ClaimedLink, savedMusicApp: MusicApp?) {
        arrival.trySend(Unit)
        startAfresh()
        read(Claimed(link, opensIn = savedMusicApp.takeUnless { link.neverAutoOpens }))
    }

    fun arrived(pasted: String) {
        arrival.trySend(Unit)
        startAfresh()
        changed(pasted)
    }

    fun back() {
        if (current.value !is State.Waiting) return
        waiting?.cancel()
        waiting = null
        current.value = State.Ready
    }

    fun leftBopPage() {
        startAfresh()
    }

    private fun startAfresh() {
        waiting?.cancel()
        waiting = null
        listening?.cancel()
        listening = null
        autoOpen = null
        text = ""
        current.value = State.Ready
        show(Panel.None)
    }

    private fun takeRefusalAway() {
        if (current.value is State.Refused) current.value = State.Ready
    }

    private fun show(panel: Panel, answering: String? = null, keepAsking: String? = null) {
        if (asking?.words != keepAsking) stopAsking()
        shown.value = panel
        answeredWords = answering
    }

    private fun stopAsking() {
        asking?.job?.cancel()
        asking = null
    }

    private fun awaitsAnswer(words: String): Boolean = asking?.let { it.words == words && it.sent } == true

    private fun ask(words: String, after: Duration) {
        asking?.job?.cancel()
        // Lazy, as on the main thread's immediate dispatcher a quick answer would otherwise come before `asking` is
        // set, and leave it pointing at a finished job.
        val job =
            scope.launch(start = CoroutineStart.LAZY) {
                if (after > Duration.ZERO) delay(after)
                asking?.sent = true
                val outcome = suggest(words)
                if (!isActive) return@launch
                asking = null
                when (outcome) {
                    is SuggestionsOutcome.Songs -> show(
                        if (outcome.songs.isEmpty()) Panel.Note(Note.NoneFound) else Panel.Songs(outcome.songs),
                        answering = words
                    )

                    SuggestionsOutcome.Link -> show(Panel.LinkRow(words, isrc = false))

                    SuggestionsOutcome.Isrc -> show(Panel.LinkRow(words, isrc = true))

                    is SuggestionsOutcome.Refused -> show(
                        if (outcome.refusal.isNoAnswer) Panel.None else Panel.Note(Note.Refused(outcome.refusal))
                    )
                }
            }
        asking = Asking(words, job)
        job.start()
    }

    private fun bop(paste: String, cover: String? = null) {
        if (current.value.holdsBox) return
        wait(State.Waiting(takingAWhile = false, cover), Asked.Paste(paste, cover)) { makeBop(paste) }
    }

    private fun read(claimed: Claimed) {
        wait(State.Waiting(takingAWhile = false, claimed = claimed), Asked.Claim(claimed)) { readBop(claimed.link.id) }
    }

    private fun wait(start: State.Waiting, asked: Asked, ask: suspend () -> PasteOutcome) {
        waiting?.cancel()
        waiting = null
        listening?.cancel()
        listening = null
        autoOpen = null
        show(Panel.None)
        current.value = start
        val askedAt = timeSource.markNow()
        waiting = scope.launch {
            when (val outcome = Wait.answer({ current.value = start.copy(takingAWhile = true) }, ask)) {
                is PasteOutcome.Made -> {
                    refused = null
                    current.value =
                        State.Made(outcome.bop, outcome.looking, maker = start.claimed == null, picked = start.cover)
                    autoOpen = start.claimed?.opensIn?.let { AutoOpenOnce(it.id, askedAt) }
                    autoOpen?.found(outcome.bop, stored = true)
                    if (outcome.looking) listen(outcome.bop, askedAt)
                }

                is PasteOutcome.Refused -> {
                    refused = asked
                    current.value = State.Refused(outcome.refusal, claimedLink = start.claimed != null)
                }
            }
        }
    }

    private fun listen(bop: Bop, askedAt: TimeMark) {
        listening?.cancel()
        listening =
            scope.launch {
                liveBop(bop, askedAt).collect { found ->
                    (current.value as? State.Made)?.takeIf { it.bop.id == bop.id }?.let {
                        current.value = it.copy(bop = found)
                        autoOpen?.found(found, stored = false)
                    }
                }
            }
    }

    private inner class AutoOpenOnce(private val savedMusicApp: String, private val askedAt: TimeMark) {
        private var opened = false

        fun found(bop: Bop, stored: Boolean) {
            if (opened || autoOpen !== this) return
            val link = bop.musicApps.firstOrNull { it.id == savedMusicApp } ?: return
            val at = if (stored) Duration.ZERO else askedAt.elapsedNow()
            if (!AutoOpen.opens(link, foundAt = at, savedMusicApp = savedMusicApp, maker = false)) return
            opened = true
            autoOpened.trySend(AutoOpened(link.url, askedAt))
        }
    }
}

object PasteBoxRules {
    val MIN_LETTERS = Look.Rules.songSearchLetters

    val LONGEST_PASTE = Look.Rules.longestPaste

    fun tooLong(text: String): Boolean = text.length > LONGEST_PASTE

    fun showsClearButton(text: String, held: Boolean): Boolean = text.isNotEmpty() && !held

    enum class OnArrival { Bop, LinkRow, IsrcRow, NoRow }

    // Copies of `LINK_PATTERN` in ../libs/paste/src/link-url.ts and `ISRC_PATTERN` in ../libs/paste/src/isrc.ts.
    private val link = Regex("""(?:^|[\s(\[<{"'])(https?://[^\s<>"']+)""", RegexOption.IGNORE_CASE)
    private val isrc =
        Regex("""(?:isrc[\s:]*)?[a-z]{2}[-\s]?[a-z0-9]{3}[-\s]?\d{2}[-\s]?\d{5}""", RegexOption.IGNORE_CASE)

    fun onArrival(text: String, pasted: Boolean): OnArrival {
        val trimmed = text.trim()
        return when {
            !isLink(trimmed) -> OnArrival.NoRow
            pasted -> OnArrival.Bop
            isIsrc(trimmed) -> OnArrival.IsrcRow
            else -> OnArrival.LinkRow
        }
    }

    /** An ISRC counts as a link in the Paste box alone. */
    fun holdsALink(text: String): Boolean = onArrival(text, pasted = false) == OnArrival.LinkRow

    /** As `linkTextIn` in ../libs/paste/src/link-url.ts reads it: a message can put punctuation right after a link. */
    fun linkIn(text: String): String? =
        link.find(text)?.groupValues?.get(1)?.trimEnd('.', ',', ';', ':', '!', '?', ')', ']', '}')

    fun songsAskedFor(text: String): String? {
        val words = text.trim()
        return if (words.codePointCount(0, words.length) < MIN_LETTERS || isLink(words)) null else words
    }

    /**
     * Compose's text field tells no paste from typing, so the edit's shape does: typing puts in one character at a
     * time, a paste more.
     */
    fun arrivedPasted(old: String, new: String): Boolean {
        val shorter = minOf(old.length, new.length)
        var same = 0
        while (same < shorter && old[same] == new[same]) same++
        var sameAtEnd = 0
        while (sameAtEnd < shorter - same &&
            old[old.length - 1 - sameAtEnd] == new[new.length - 1 - sameAtEnd]
        ) {
            sameAtEnd++
        }
        val end = new.length - sameAtEnd
        if (end <= same) return false
        // From the start of the character the edit begins in, as part of an emoji can match the one before it.
        val characters = BreakIterator.getCharacterInstance().apply { setText(new) }
        var at = if (characters.isBoundary(same)) same else characters.preceding(same)
        var count = 0
        while (at in 0 until end) {
            at = characters.following(at)
            count++
        }
        return count > 1
    }

    // A bare host and path is not a link here: it goes as words, as on boppin.de.
    fun isLink(text: String): Boolean =
        link.containsMatchIn(text) || text.startsWith("spotify:", ignoreCase = true) || isIsrc(text)

    private fun isIsrc(text: String): Boolean = isrc.matches(text)
}
