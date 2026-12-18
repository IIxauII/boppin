package de.boppin

import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.TimeMark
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

data class LiveLink(
    val id: String,
    val url: String
)

sealed interface LiveMessage {
    data class Links(val links: List<LiveLink>) : LiveMessage

    data object Done : LiveMessage

    companion object {
        fun read(text: String): LiveMessage? {
            val json = jsonObject(text) ?: return null
            return when (json.text("type")) {
                "snapshot", "link" -> {
                    val links = json["links"] as? JsonArray ?: return null
                    Links(links.mapNotNull { (it as? JsonObject)?.let(::liveLink) })
                }

                "done" -> Done

                else -> null
            }
        }

        private fun liveLink(json: JsonObject): LiveLink? =
            LiveLink(id = json.text("id") ?: return null, url = json.text("url") ?: return null)
    }
}

class LiveLinks(bop: Bop) {
    var bop: Bop = bop
        private set

    var doneAt: Duration? = null
        private set

    val stopsListeningAt: Duration
        get() = minOf(doneAt ?: LISTEN_FOR, LISTEN_FOR)

    fun listening(at: Duration): Boolean = at < stopsListeningAt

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

    private fun replaceSearchLink(link: LiveLink): MusicAppLink? {
        if (!link.url.startsWith("https://")) return null
        val index = bop.musicApps.indexOfFirst { it.id == link.id }
        if (index < 0 || bop.musicApps[index].real) return null
        val real = bop.musicApps[index].copy(url = link.url, real = true)
        bop = bop.copy(musicApps = bop.musicApps.toMutableList().also { it[index] = real })
        return real
    }

    companion object {
        val LISTEN_FOR: Duration = Look.Rules.liveLinksFor.milliseconds
    }
}

fun liveBop(
    bop: Bop,
    messages: () -> Flow<String>,
    startedAt: TimeMark,
    inSight: StateFlow<Boolean> = MutableStateFlow(true)
): Flow<Bop> = channelFlow {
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
                            // A socket that can't open or drops loses nothing, as the links are stored.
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
            // Without this wait, a socket that dropped would be opened again at once, over and over.
            if (!left) inSight.first { !it }
        }
    }
}
