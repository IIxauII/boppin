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
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

private const val STAND_IN_CAUGHT_HOST = "stand-in.test"

/** The rule in ../libs/bop/cases/sending-a-song-link-on.json, from the moment boppin got the link. */
class SendingOn(
    private val scope: CoroutineScope,
    private val handedIn: String,
    private val way: Way,
    private val savedMusicApp: MusicApp?,
    private val makeBop: suspend (String) -> PasteOutcome,
    private val liveBop: (Bop, TimeMark) -> Flow<Bop>,
    private val timeSource: TimeSource = TimeSource.Monotonic
) {
    /** Through Open in my music app, or by Catching. */
    enum class Way { Shared, Caught }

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

        data class StepsAside(val link: String) : State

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
        if (way == Way.Caught && !isCaughtLink(handedIn)) return State.EndsWithNothing
        if (!PasteBoxRules.holdsALink(handedIn)) return State.EndsWithNothing
        if (PasteBoxRules.tooLong(handedIn)) return unlessCaught(State.EndsWithNothing)
        val musicApp = savedMusicApp ?: return unlessCaught(State.PicksAMusicApp)
        val link = PasteBoxRules.linkIn(handedIn)
        if (link != null && isOnLinkHost(link, musicApp.id)) return unlessCaught(State.OpensTheLinkAsItIs(link))
        return State.Waiting(musicApp, takingAWhile = false)
    }

    private fun isCaughtLink(link: String): Boolean {
        if (!LinkOut.isWebUrl(link)) return false
        if (MusicAppLinkHosts.BY_MUSIC_APP.keys.any { isOnLinkHost(link, it) }) return true
        return BuildConfig.DEBUG && link.toHttpUrlOrNull()?.let {
            it.username.isEmpty() && it.password.isEmpty() && it.host == STAND_IN_CAUGHT_HOST
        } == true
    }

    private fun unlessCaught(shared: State): State = when (way) {
        Way.Shared -> shared
        Way.Caught -> State.StepsAside(handedIn)
    }

    private fun ask(musicApp: MusicApp) {
        current.value = State.Waiting(musicApp, takingAWhile = false)
        attempt = scope.launch {
            val gotAt = timeSource.markNow()
            var bopId: String? = null
            val end =
                Wait.untilGiveUp({ current.value = State.Waiting(musicApp, takingAWhile = true) }) {
                    when (val outcome = makeBop(handedIn)) {
                        is PasteOutcome.Refused -> unlessCaught(State.Refused(outcome.refusal))

                        is PasteOutcome.Made -> {
                            bopId = outcome.bop.id
                            realLink(outcome, musicApp, gotAt) ?: State.ShowsTheBopPage(outcome.bop.id)
                        }
                    }
                }
            current.value =
                end ?: bopId?.let(State::ShowsTheBopPage) ?: unlessCaught(State.Refused(Refusal.musicAppNotAnswering))
        }
    }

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
