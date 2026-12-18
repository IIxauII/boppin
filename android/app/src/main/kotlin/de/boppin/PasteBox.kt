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

/**
 * The Paste box on the boppin app's first screen: what it holds, where a paste has got to, and what shows by it while a
 * person types. The text field shows [text] and tells the box each change, as a person makes it. A paste lands the Maker
 * on the bop's Bop page, never Auto-opened, and while its look runs, `liveBop` fills it with each real link as it is
 * found, until the Maker leaves it. Typed words are never logged.
 *
 * A Claimed link ([open]) waits on the same wait with the box empty, and lands the Receiver on the bop's Bop page,
 * Auto-opening their Saved music app's real link ([autoOpens]) if it is stored or a Live link finds it in time; its
 * refusal is the box's like any other, and Try again opens the link again.
 */
class PasteBox(
    private val scope: CoroutineScope,
    private val makeBop: suspend (String) -> PasteOutcome,
    /** A Bop page's bop as its Live links fill it, from when the bop was asked for ([liveBop]). */
    private val liveBop: (Bop, TimeMark) -> Flow<Bop>,
    private val suggest: suspend (String) -> SuggestionsOutcome = { SuggestionsOutcome.Songs(emptyList()) },
    /** Where the box's text is kept: the boppin app saves it with the activity's state. */
    text: MutableState<String> = mutableStateOf(""),
    private val readBop: suspend (String) -> PasteOutcome = { PasteOutcome.Refused(Refusal.noConnection) },
    /** Auto-open's 10 s count from when the bop was asked for, by this clock. */
    private val timeSource: TimeSource = TimeSource.Monotonic
) {
    companion object {
        /** After the last letter typed, before the words are asked for: boppin.de's. */
        val PAUSE: Duration = Look.Times.suggestionsPause.milliseconds
    }

    sealed interface State {
        /** The box is greyed, and takes no tap, focus or edit: while it waits, and from the bop's coming until the Bop page covers it. */
        val holdsBox: Boolean get() = this is Waiting || this is Made

        data object Ready : State

        /**
         * The box holds what was pasted or picked from, greyed, and the record carries the wait's words. A picked
         * Suggestion's `cover` is the record's label while it waits. A Claimed link's wait (`claimed`) has the box
         * empty, and says it opens in the Saved music app.
         */
        data class Waiting(val takingAWhile: Boolean, val cover: String? = null, val claimed: Claimed? = null) : State {
            /** What the record tells a screen reader; `openingIn` names [Claimed.opensIn]. */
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

        /** `claimedLink`: the refusal ends a Claimed link's wait, whose record is still on its way back to its rest. */
        data class Refused(val refusal: Refusal, val claimedLink: Boolean = false) : State

        /**
         * The Maker, or the Receiver of a Claimed link (`maker` false), lands on the bop's Bop page; `looking` is true
         * while a look for the bop runs. A picked Suggestion's cover (`picked`) stays the record's label until the Bop
         * page is there.
         */
        data class Made(val bop: Bop, val looking: Boolean, val maker: Boolean = true, val picked: String? = null) :
            State
    }

    /**
     * A Claimed link opened, and the Saved music app it is about to open in: as it was when the link was opened, and
     * none for an address with its browser meaning, which is never Auto-opened.
     */
    data class Claimed(val link: ClaimedLink, val opensIn: MusicApp?)

    /** What shows under the box while a person types: the Suggestions, a link's own row, or a note saying why no song shows. */
    sealed interface Panel {
        data object None : Panel

        data class Songs(val songs: List<Suggestion>) : Panel

        /** "Bop this link", or "Bop this ISRC", for a link or an ISRC that didn't bop on paste. */
        data class LinkRow(val link: String, val isrc: Boolean) : Panel

        data class Note(val note: PasteBox.Note) : Panel
    }

    /** boppin.de's notes under its Paste box, which mean the same here. */
    sealed interface Note {
        data object Finding : Note

        data object NoneFound : Note

        /** Return with fewer letters than a song search needs. */
        data object KeepTyping : Note

        /** Return with nothing in the box. */
        data object EmptyBox : Note

        /** The Worker refused the song search, such as past the Visitor limit, or had no answer. */
        data class Refused(val refusal: Refusal) : Note
    }

    private class Asking(val words: String, val job: Job) {
        /** Asked, past the pause. */
        var sent = false
    }

    /** Compose's state, not a flow: the text field reads it back in the same frame, or the keyboard's edits jump. */
    var text by text
        private set

    private val current = MutableStateFlow<State>(State.Ready)
    val state: StateFlow<State> = current.asStateFlow()

    private val shown = MutableStateFlow<Panel>(Panel.None)
    val panel: StateFlow<Panel> = shown.asStateFlow()

    /** What a refusal answered, for Try again: a paste's text, never logged, with a picked Suggestion's cover, or a Claimed link. */
    private sealed interface Asked {
        data class Paste(val text: String, val cover: String?) : Asked

        data class Claim(val claimed: Claimed) : Asked
    }

    private var refused: Asked? = null

    /**
     * Auto-open for the last Bop page a Claimed link reached. It opens only while it is this one and the page's Live
     * links are listened to: leaving the page stops the listening. Leaving boppin cancels nothing ([AutoOpen]).
     */
    private var autoOpen: AutoOpenOnce? = null

    private class AutoOpened(val url: String, val askedAt: TimeMark)

    private val autoOpened = Channel<AutoOpened>(Channel.BUFFERED)

    /**
     * Each real link Auto-open picked, once: the boppin app opens it in its music app, or in the browser. One picked
     * while boppin was out of sight is taken on coming back: 10 s or later after the bop was asked for, the Bop page
     * shows alone.
     */
    val autoOpens: Flow<String> =
        autoOpened.receiveAsFlow().filter { it.askedAt.elapsedNow() < AutoOpen.WITHIN }.map { it.url }

    private val arrival = Channel<Unit>(Channel.CONFLATED)

    /** A Claimed link or Open in boppin's text came: the first screen closes what is open over it. */
    val arrivals: Flow<Unit> = arrival.receiveAsFlow()

    /** The wait under way, cancelled with its request when it ends any other way than by its answer. */
    private var waiting: Job? = null

    /** Held here, not by the Bop page, so turning the phone neither loses a found link nor listens again. */
    private var listening: Job? = null

    /** The words `panel`'s songs or none-found note are for. */
    private var answeredWords: String? = null

    private var asking: Asking? = null

    /** Only where trying again can help: a music app that didn't answer, or no connection. */
    val canTryAgain: Boolean
        get() = (current.value as? State.Refused)?.refusal?.canRetry == true

    /**
     * A refusal goes once the box changes. A link that arrives pasted bops at once, a typed one gets its row
     * (`../libs/paste/cases/link-row.json`); words are asked for after the pause, once they are enough letters
     * (`../libs/paste/cases/song-search-letters.json`). Text longer than boppin takes stays in the box, and nothing
     * else happens (`../libs/paste/cases/longest-paste.json`).
     */
    fun changed(new: String) {
        val old = text
        if (current.value is State.Waiting || old == new) return
        text = new
        if (current.value is State.Refused) current.value = State.Ready
        if (PasteBoxRules.tooLong(new)) return show(Panel.None)
        val trimmed = new.trim()
        when (PasteBoxRules.onArrival(new, pasted = PasteBoxRules.arrivedPasted(old, new))) {
            PasteBoxRules.OnArrival.Bop -> bop(new)

            PasteBoxRules.OnArrival.LinkRow -> show(Panel.LinkRow(trimmed, isrc = false))

            PasteBoxRules.OnArrival.IsrcRow -> show(Panel.LinkRow(trimmed, isrc = true))

            PasteBoxRules.OnArrival.NoRow -> {
                val words = PasteBoxRules.songsAskedFor(new) ?: return show(Panel.None)
                if (words == answeredWords) return stopAsking()
                // Only the white space around the words changed, and their search is out.
                if (awaitsAnswer(words)) return
                // A note is for the text it was shown for, but a refusal's is for the time: it stays until the next
                // answer. Songs for other words stay until new ones come.
                val stays =
                    when (val now = shown.value) {
                        Panel.None, is Panel.Songs -> true

                        is Panel.LinkRow -> false

                        is Panel.Note ->
                            when (now.note) {
                                is Note.Refused -> true
                                Note.Finding, Note.NoneFound, Note.KeepTyping, Note.EmptyBox -> false
                            }
                    }
                if (!stays) show(Panel.None)
                ask(words, PAUSE)
            }
        }
    }

    /** Return on the keyboard. A link bops; words are never pasted, only a Suggestion picked from them, so Return asks for them at once, or says what the box needs. */
    fun submit() {
        if (current.value is State.Waiting || PasteBoxRules.tooLong(text)) return
        val trimmed = text.trim()
        if (PasteBoxRules.isLink(trimmed)) return bop(text)
        val row = shown.value as? Panel.LinkRow
        if (row != null && row.link == trimmed) return bop(row.link)
        val words =
            PasteBoxRules.songsAskedFor(text)
                ?: return show(Panel.Note(if (trimmed.isEmpty()) Note.EmptyBox else Note.KeepTyping))
        if (words == answeredWords) return
        show(Panel.Note(Note.Finding), keepAsking = words)
        // At once, as on boppin.de, unless these words are already asked for.
        if (!awaitsAnswer(words)) ask(words, Duration.ZERO)
    }

    /** The clear button (×): an empty box, and nothing under it. It shows only while no wait runs ([PasteBoxRules.showsClearButton]). */
    fun clear() {
        changed("")
    }

    /** A Suggestion: its link is pasted, its cover becomes the record's label, and the Maker lands on its Bop page. */
    fun pick(song: Suggestion) {
        bop(song.link, song.cover)
    }

    /** The "Bop this link" or "Bop this ISRC" row: its link is pasted. */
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

    /**
     * A Claimed link: it takes the place of whatever the box was doing, a wait or a Bop page included, and waits for its
     * bop with the box empty. `savedMusicApp` is the Saved music app as the link is opened.
     */
    fun open(link: ClaimedLink, savedMusicApp: MusicApp?) {
        arrival.trySend(Unit)
        startAfresh()
        read(Claimed(link, opensIn = savedMusicApp.takeUnless { link.browserOnly }))
    }

    /**
     * Text from outside the box, Open in boppin's, taken as a paste whatever the box was doing: it replaces the text, a
     * refusal, a wait and a Bop page. A link starts the paste's wait at once; words get their Suggestions.
     */
    fun arrived(pasted: String) {
        arrival.trySend(Unit)
        startAfresh()
        changed(pasted)
    }

    /** The system's Back during a wait stops it as a refusal does, without the note; the box keeps what it held. */
    fun back() {
        if (current.value !is State.Waiting) return
        waiting?.cancel()
        waiting = null
        current.value = State.Ready
    }

    /** Back from the Bop page: an empty box. */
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

    /** Shows `panel`, which holds the songs for `answering`, or none found for it. Asking for any other words than `keepAsking` stops. */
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
        // Started once `asking` holds it: on the main thread's immediate dispatcher a quick answer would otherwise be
        // shown before `asking` is set, and leave it pointing at a finished job.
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

                    // No answer shows nothing: the words are asked for again at the next change.
                    is SuggestionsOutcome.Refused -> show(
                        if (outcome.refusal.isNoAnswer) Panel.None else Panel.Note(Note.Refused(outcome.refusal))
                    )
                }
            }
        asking = Asking(words, job)
        job.start()
    }

    private fun bop(paste: String, cover: String? = null) {
        if (current.value is State.Waiting) return
        wait(State.Waiting(takingAWhile = false, cover), Asked.Paste(paste, cover)) { makeBop(paste) }
    }

    private fun read(claimed: Claimed) {
        wait(State.Waiting(takingAWhile = false, claimed = claimed), Asked.Claim(claimed)) { readBop(claimed.link.id) }
    }

    /**
     * The wait: it ends in the bop, a refusal, or the give-up. An answer after it ended never comes: the request is
     * cancelled with it.
     */
    private fun wait(start: State.Waiting, asked: Asked, ask: suspend () -> PasteOutcome) {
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
                    (current.value as? State.Made)?.let { current.value = it.copy(bop = found) }
                    autoOpen?.found(found, stored = false)
                }
            }
    }

    /** Auto-open for one Bop page reached through a Claimed link: the Saved music app's link, at most once. */
    private inner class AutoOpenOnce(private val savedMusicApp: String, private val askedAt: TimeMark) {
        private var opened = false

        /** A link stored when the bop was asked for counts as found then (0 s); a Live link when it comes. */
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

/** The Paste box's rules the boppin apps share with boppin.de's (`../website/src/paste-box-rules.ts`). */
object PasteBoxRules {
    val MIN_LETTERS = Look.Rules.songSearchLetters

    /** The longest text boppin takes, in UTF-16 code units before any trimming. */
    val LONGEST_PASTE = Look.Rules.longestPaste

    fun tooLong(text: String): Boolean = text.length > LONGEST_PASTE

    /** The clear button (×) shows once the box holds text, and never while a wait `held` the box. */
    fun showsClearButton(text: String, held: Boolean): Boolean = text.isNotEmpty() && !held

    enum class OnArrival { Bop, LinkRow, IsrcRow, NoRow }

    // `LINK_PATTERN` in ../libs/paste/src/link-url.ts and `ISRC_PATTERN` in ../libs/paste/src/isrc.ts.
    private val link = Regex("""https?://[^\s<>"']+""", RegexOption.IGNORE_CASE)
    private val isrc =
        Regex("""(?:isrc[\s:]*)?[a-z]{2}[-\s]?[a-z0-9]{3}[-\s]?\d{2}[-\s]?\d{5}""", RegexOption.IGNORE_CASE)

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

    /** The words Suggestions are asked for, or null: too few letters, counted as boppin.de counts them (code points, not UTF-16 units), or a link. */
    fun songsAskedFor(text: String): String? {
        val words = text.trim()
        return if (words.codePointCount(0, words.length) < MIN_LETTERS || isLink(words)) null else words
    }

    /**
     * Compose's text field tells no paste from typing, so the edit's shape does: typing puts in one character at a
     * time, a paste more, even over a selection as long as itself (`../libs/paste/cases/typed-or-pasted.json`). A
     * character is one as a person sees it, a grapheme cluster: one emoji is one, however many UTF-16 units it takes.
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
    fun isLink(text: String): Boolean = link.containsMatchIn(text) || text.startsWith("spotify:") || isIsrc(text)

    private fun isIsrc(text: String): Boolean = isrc.matches(text)
}
