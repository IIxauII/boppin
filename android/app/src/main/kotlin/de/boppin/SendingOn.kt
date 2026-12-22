package de.boppin

import android.content.res.Resources
import kotlin.time.TimeMark
import kotlin.time.TimeSource
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.firstOrNull
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.mapNotNull
import kotlinx.coroutines.launch

/** The rule for a shared link in libs/bop/cases/sending-a-song-link-on.json, from the moment boppin got it. */
class SendingOn(
    private val scope: CoroutineScope,
    private val handedIn: String,
    private val savedMusicApp: MusicApp?,
    private val makeBop: suspend (String) -> PasteOutcome,
    private val liveBop: (Bop, TimeMark) -> Flow<Bop>,
    private val timeSource: TimeSource = TimeSource.Monotonic
) {
    sealed interface State {
        data class Waiting(val opensIn: MusicApp, val takingAWhile: Boolean) : State {
            fun said(resources: Resources): String = if (takingAWhile) {
                resources.getString(R.string.takingAWhile)
            } else {
                resources.getString(R.string.openingIn, opensIn.name)
            }
        }

        data class Refused(val refusal: Refusal) : State

        data class OpensTheLinkAsItIs(val url: String) : State

        data class OpensTheBopsLink(val url: String, val bopId: String) : State

        data class ShowsTheBopPage(val bopId: String) : State

        data object PicksAMusicApp : State

        data object EndsWithNothing : State
    }

    private var attempt: Job? = null

    private val current = MutableStateFlow(start())
    val state: StateFlow<State> = current.asStateFlow()

    init {
        (current.value as? State.Waiting)?.let { ask(it.opensIn) }
    }

    fun tryAgain() {
        val musicApp = savedMusicApp ?: return
        if ((current.value as? State.Refused)?.refusal?.canRetry == true) ask(musicApp)
    }

    fun stop() {
        attempt?.cancel()
        current.value = State.EndsWithNothing
    }

    private fun start(): State {
        if (PasteBoxRules.tooLong(handedIn) || !PasteBoxRules.holdsALink(handedIn)) return State.EndsWithNothing
        val musicApp = savedMusicApp ?: return State.PicksAMusicApp
        val link = PasteBoxRules.linkIn(handedIn)
        if (link != null && isOnLinkHost(link, musicApp.id)) return State.OpensTheLinkAsItIs(link)
        return State.Waiting(musicApp, takingAWhile = false)
    }

    private fun ask(musicApp: MusicApp) {
        current.value = State.Waiting(musicApp, takingAWhile = false)
        attempt = scope.launch {
            val gotAt = timeSource.markNow()
            var bopId: String? = null
            val end =
                Wait.untilGiveUp({ current.value = State.Waiting(musicApp, takingAWhile = true) }) {
                    when (val outcome = makeBop(handedIn)) {
                        is PasteOutcome.Refused -> State.Refused(outcome.refusal)

                        is PasteOutcome.Made -> {
                            bopId = outcome.bop.id
                            realLink(outcome, musicApp, gotAt) ?: State.ShowsTheBopPage(outcome.bop.id)
                        }
                    }
                }
            current.value = end ?: bopId?.let(State::ShowsTheBopPage) ?: State.Refused(Refusal.musicAppNotAnswering)
        }
    }

    /** Null once the look is done without one. */
    private suspend fun realLink(made: PasteOutcome.Made, musicApp: MusicApp, gotAt: TimeMark): State? = flow {
        emit(made.bop)
        if (made.looking) emitAll(liveBop(made.bop, gotAt))
    }
        .mapNotNull { bop ->
            bop.musicApps
                .firstOrNull { AutoOpen.opens(it, gotAt.elapsedNow(), savedMusicApp = musicApp.id, maker = false) }
                ?.let { State.OpensTheBopsLink(it.url, bop.id) }
        }
        .firstOrNull()
}
