package de.boppin

import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.channelFlow
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.mapNotNull
import kotlinx.coroutines.flow.takeWhile
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlin.time.Duration
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeMark

/** A real link a look found, as the Live links socket sends it: the music app by `id`, as a bop names it. */
data class LiveLink(
    val id: String,
    /** As it came: the rule, not the reading, turns away one that doesn't open an https address. */
    val url: String,
)

/**
 * A message on `GET /api/v1/bops/<id>/live` (`../libs/bop/answers/README.md`): the real links so far when the socket
 * opens (`snapshot`), each new one as a look finds it (`link`), then the look's end (`done`).
 */
sealed interface LiveMessage {
    data class Links(val links: List<LiveLink>) : LiveMessage

    data object Done : LiveMessage

    companion object {
        /** Null for a message the boppin app doesn't know, such as a type a newer Worker sends: it is passed by. */
        fun read(text: String): LiveMessage? {
            val json = jsonObject(text) ?: return null
            return when (json.text("type")) {
                "snapshot", "link" -> {
                    val links = json["links"] as? JsonArray ?: return null
                    // One link that doesn't read is dropped rather than the message, as boppin.de passes it by.
                    Links(links.mapNotNull { (it as? JsonObject)?.let(::liveLink) })
                }
                "done" -> Done
                else -> null
            }
        }

        private fun liveLink(json: JsonObject): LiveLink? = LiveLink(id = json.text("id") ?: return null, url = json.text("url") ?: return null)
    }
}

/**
 * The Live links rule boppin.de's bop page follows (`../libs/bop/cases/live-links.json`, `bopPageRules` in
 * `../website/src/bop-page-rules.ts`). Times are since the bop was asked for: a Claimed link's read, or a paste.
 */
class LiveLinks(bop: Bop) {
    var bop: Bop = bop
        private set

    var doneAt: Duration? = null
        private set

    val stopsListeningAt: Duration
        get() = minOf(doneAt ?: LISTEN_FOR, LISTEN_FOR)

    fun listening(at: Duration): Boolean = at < stopsListeningAt

    /** Returns the real links that replaced a search link. */
    fun receive(message: LiveMessage, at: Duration): List<MusicAppLink> {
        if (!listening(at)) return emptyList()
        return when (message) {
            LiveMessage.Done -> {
                doneAt = at
                emptyList()
            }
            is LiveMessage.Links -> message.links.mapNotNull(::replaceSearchLink)
        }
    }

    /** A music app showing a real link, or with no row on the page, keeps what it shows. */
    private fun replaceSearchLink(link: LiveLink): MusicAppLink? {
        if (!link.url.startsWith("https://")) return null
        val index = bop.musicApps.indexOfFirst { it.id == link.id }
        if (index < 0 || bop.musicApps[index].real) return null
        val real = bop.musicApps[index].copy(url = link.url, real = true)
        bop = bop.copy(musicApps = bop.musicApps.toMutableList().also { it[index] = real })
        return real
    }

    companion object {
        /** A paste's request lives up to 30 s after its answer, and the look's lock a little longer (`LOOK_LOCK_MS` in `../libs/bop/src/live-links.ts`). */
        val LISTEN_FOR: Duration = 35.seconds
    }
}

/**
 * A Bop page's bop, each time a Live link replaces a search link on it, until the look's done or 35 s after the bop was
 * asked for (`startedAt`), however long a Claimed link's read took. `messages` opens the socket: one that can't open or
 * drops changes nothing, as the links are stored. While boppin is out of sight (`inSight`) no socket is open; coming
 * back while the page still listens opens one again, and its snapshot is the one ask for the links found meanwhile.
 * Collection ending, as when the person leaves the Bop page, closes the socket.
 */
fun liveBop(bop: Bop, messages: () -> Flow<String>, startedAt: TimeMark, inSight: StateFlow<Boolean> = MutableStateFlow(true)): Flow<Bop> =
    channelFlow {
        val links = LiveLinks(bop)
        withTimeoutOrNull(LiveLinks.LISTEN_FOR - startedAt.elapsedNow()) {
            while (true) {
                inSight.first { it }
                if (!links.listening(startedAt.elapsedNow())) break
                var left = false
                coroutineScope {
                    val socket =
                        launch {
                            messages()
                                .catch {}
                                .mapNotNull(LiveMessage::read)
                                .takeWhile { message ->
                                    val at = startedAt.elapsedNow()
                                    if (links.receive(message, at).isNotEmpty()) send(links.bop)
                                    links.listening(at)
                                }
                                .collect()
                        }
                    val leaving =
                        launch {
                            inSight.first { !it }
                            left = true
                            socket.cancel()
                        }
                    socket.invokeOnCompletion { leaving.cancel() }
                }
                if (!links.listening(startedAt.elapsedNow())) break
                // A socket that dropped is not opened again until boppin is left and come back to.
                if (!left) inSight.first { !it }
            }
        }
    }
